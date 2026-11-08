'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { MyEventDto } from '@lightning/shared';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { useMe } from '@/lib/queries';
import { Badge } from '@/components/ui';
import { GlitchText } from '@/components/glitch';

export default function RunnerHome() {
  const me = useMe();
  const events = useQuery({
    queryKey: ['me', 'events'],
    queryFn: () => api<{ events: MyEventDto[] }>('/me/events').then((r) => r.events),
    refetchInterval: 20_000,
  });
  const first = events.data?.[0]?.participant.fullName.split(' ')[0];

  return (
    <div className="space-y-10">
      <div>
        <p className="heading text-sm">{first ? `hey ${first}` : 'hey runner'}</p>
        <h1 className="display mt-3 text-[clamp(56px,15vw,120px)]">
          <GlitchText text="your runs" onMount />
        </h1>
        <p className="keep-case mt-3 text-sm tracking-[0.06em] text-dim">{me.data?.email}</p>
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
              <Link href={`/me/${e.event.id}`} className="grid grid-cols-[1fr_auto] items-center gap-5 px-1 py-5">
                <span className="min-w-0">
                  <span className="keep-case block truncate text-[22px] font-medium tracking-[0.05em]">{e.event.name}</span>
                  <span className="mt-1 block truncate text-sm tracking-[0.06em] text-dim">
                    {e.event.venueName ?? 'venue tba'} · {fmtDateTime(e.event.checkinOpensAt, e.event.timezone)}
                  </span>
                </span>
                {e.checkIn ? (
                  <Badge on color={e.clan?.color}>
                    {e.clan ? e.clan.name : 'checked in'}
                  </Badge>
                ) : e.checkInOpen ? (
                  <Badge>check-in open</Badge>
                ) : (
                  <Badge>{e.event.status === 'closed' ? 'closed' : 'not open yet'}</Badge>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
