'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useLiveEvent } from '@/lib/live';
import { useEvent } from '@/lib/queries';
import { GlitchText } from '@/components/glitch';

const TABS = [
  { href: '', label: 'attendance' },
  { href: '/participants', label: 'participants' },
  { href: '/clans', label: 'clans' },
  { href: '/door', label: 'door qr' },
  { href: '/activity', label: 'activity' },
  { href: '/sheets', label: 'sheets' },
  { href: '/settings', label: 'settings' },
];

export default function EventLayout({ children }: { children: React.ReactNode }) {
  const { eventId } = useParams<{ eventId: string }>();
  const pathname = usePathname();
  const event = useEvent(eventId);
  const live = useLiveEvent(eventId);
  const base = `/events/${eventId}`;
  const overview = pathname === base;
  // On a phone the active tab can start off-screen; bring it into view.
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    tabs.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname]);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between gap-3">
          <Link href="/events" className="btn btn-ghost -ml-2">
            ← events
          </Link>
          <span
            className="inline-flex items-center gap-2 text-sm font-medium tracking-[0.24em]"
            title={live === 'offline' ? 'connection lost, retrying' : 'this page updates by itself'}
          >
            <span className={`dot !size-2 ${live === 'live' ? 'live-pulse bg-fg' : ''}`} />
            {live === 'offline' ? 'offline' : 'live'}
          </span>
        </div>
        {/* The poster-size title belongs to the overview; working tabs keep it small so content starts higher. */}
        <h1 className={`display keep-case mt-2 break-words ${overview ? 'text-[clamp(36px,7vw,72px)]' : 'text-[clamp(28px,4.5vw,40px)] !leading-none'}`}>
          {event.data ? overview ? <GlitchText text={event.data.name} trigger={event.data.id} onMount /> : event.data.name : ' '}
        </h1>
        {event.data?.venueName && <p className="keep-case mt-2 text-dim">{event.data.venueName}</p>}
      </div>
      <nav ref={tabs} aria-label="event sections" className="tabs -mx-4 px-4 sm:mx-0 sm:px-0">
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
