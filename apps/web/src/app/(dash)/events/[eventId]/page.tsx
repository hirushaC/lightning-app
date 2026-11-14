'use client';

import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useCountUp } from '@/components/glitch';
import Link from 'next/link';
import { fmtClock } from '@/lib/format';
import { useEvent, useStats } from '@/lib/queries';
import { Badge, Card, Stat } from '@/components/ui';

export default function AttendancePage() {
  const { eventId } = useParams<{ eventId: string }>();
  const event = useEvent(eventId);
  const stats = useStats(eventId);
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
    <div className="space-y-10">
      <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
        <Stat label="registered" value={s ? registered : '…'} />
        <Stat label="checked in" value={s ? checkedIn : '…'} sub={`${pct}% of registered`} />
        <Stat label="not here yet" value={s ? notHere : '…'} />
        <Stat label="waiting for a clan" value={s ? unassigned : '…'} sub={s?.unassigned ? 'add clans or raise capacity' : undefined} />
      </div>

      <div className="grid items-start gap-10 lg:grid-cols-2">
        <Card title="clans">
          {s?.clans.length === 0 && <p className="text-sm tracking-[0.04em] text-dim">no clans yet.</p>}
          <ul className="space-y-5">
            {s?.clans.map((c) => (
              <li key={c.id}>
                <div className="flex items-center justify-between gap-3">
                  <span className="keep-case flex items-center gap-2.5 text-lg font-medium tracking-[0.05em]">
                    <span className="dot" style={{ background: c.color }} />
                    {c.name}
                  </span>
                  <span className="tabular-nums tracking-[0.04em] text-dim">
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
          {s?.recent.length === 0 && <p className="text-sm tracking-[0.04em] text-dim">no check-ins yet.</p>}
          <ul className="rows -mt-2 !border-t-0">
            {s?.recent.map((r) => (
              <li key={r.participantId} className={`flex items-center justify-between gap-3 py-3 ${fresh.has(r.participantId) ? 'arrive' : ''}`}>
                <div className="min-w-0">
                  <div className="keep-case truncate text-[17px] font-medium">{r.fullName}</div>
                  <div className="text-sm tracking-[0.04em] text-dim">
                    {fmtClock(r.checkedInAt, event.data?.timezone)} · {r.method === 'organizer' ? 'by an organiser' : r.method === 'qr' ? 'door qr' : 'by location'}
                  </div>
                </div>
                {r.clan ? <Badge color={r.clan.color}>{r.clan.name}</Badge> : <Badge>no clan</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="text-center">
        <Link href={`/events/${eventId}/door`} className="btn btn-quiet">
          show the door qr
        </Link>
      </div>
    </div>
  );
}
