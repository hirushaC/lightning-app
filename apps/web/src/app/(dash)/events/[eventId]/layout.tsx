'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useLiveEvent } from '@/lib/live';
import { useEvent } from '@/lib/queries';

const TABS = [
  { href: '', label: 'Attendance' },
  { href: '/participants', label: 'Participants' },
  { href: '/clans', label: 'Clans' },
  { href: '/sheets', label: 'Google Sheets' },
  { href: '/settings', label: 'Settings' },
];

export default function EventLayout({ children }: { children: React.ReactNode }) {
  const { eventId } = useParams<{ eventId: string }>();
  const pathname = usePathname();
  const event = useEvent(eventId);
  const live = useLiveEvent(eventId);
  const base = `/events/${eventId}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/events" className="text-sm text-slate-500 hover:underline">
            ← Events
          </Link>
          <h1 className="text-2xl font-semibold">{event.data?.name ?? '…'}</h1>
        </div>
        <span
          className="inline-flex items-center gap-2 text-xs text-slate-500"
          title={live === 'live' ? 'Receiving live updates' : 'Live stream unavailable; refreshing every 15 seconds'}
        >
          <span className={`size-2 rounded-full ${live === 'live' ? 'animate-pulse bg-emerald-500' : 'bg-amber-500'}`} />
          {live === 'live' ? 'Live' : live === 'connecting' ? 'Connecting…' : 'Polling'}
        </span>
      </div>
      <nav className="-mx-4 flex gap-1 overflow-x-auto border-b border-slate-200 px-4 dark:border-slate-800">
        {TABS.map((t) => {
          const href = base + t.href;
          const active = t.href === '' ? pathname === base : pathname.startsWith(href);
          return (
            <Link
              key={t.href}
              href={href}
              className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
                active ? 'border-indigo-600 font-medium text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}
