'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useLiveEvent } from '@/lib/live';
import { useEvent } from '@/lib/queries';
import { GlitchText } from '@/components/glitch';

const TABS = [
  { href: '', label: 'attendance' },
  { href: '/participants', label: 'participants' },
  { href: '/clans', label: 'clans' },
  { href: '/sheets', label: 'sheets' },
  { href: '/settings', label: 'settings' },
];

export default function EventLayout({ children }: { children: React.ReactNode }) {
  const { eventId } = useParams<{ eventId: string }>();
  const pathname = usePathname();
  const event = useEvent(eventId);
  const live = useLiveEvent(eventId);
  const base = `/events/${eventId}`;

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center justify-between gap-3">
          <Link href="/events" className="btn btn-ghost -ml-2">
            ← events
          </Link>
          <span
            className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.24em]"
            title={live === 'live' ? 'receiving live updates' : 'live stream unavailable; refreshing every 15 seconds'}
          >
            <span className={`dot !size-2 ${live === 'live' ? 'live-pulse bg-fg' : ''}`} />
            {live === 'live' ? 'live' : live === 'connecting' ? 'connecting' : 'polling'}
          </span>
        </div>
        <h1 className="display keep-case mt-3 break-words text-[clamp(40px,9vw,96px)]">
          {event.data ? <GlitchText text={event.data.name} trigger={event.data.id} onMount /> : ' '}
        </h1>
        {event.data?.venueName && <p className="mt-3 tracking-[0.12em] text-dim">{event.data.venueName}</p>}
      </div>
      <nav className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        {TABS.map((t) => {
          const href = base + t.href;
          const active = t.href === '' ? pathname === base : pathname.startsWith(href);
          return (
            <Link key={t.href} href={href} className="tab" aria-current={active ? 'page' : undefined}>
              {t.label}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}
