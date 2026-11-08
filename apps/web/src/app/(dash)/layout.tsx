'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useMe } from '@/lib/queries';
import { Bolt } from '@/components/bolt';
import { EffectsToggle, LightningProvider } from '@/components/lightning';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const user = me.data;
  const notOrganizer = user && user.role !== 'organizer' && user.role !== 'admin';

  useEffect(() => {
    if (me.isError) router.replace('/login?as=organiser');
    // Runners who land here go to their own portal.
    else if (notOrganizer) router.replace('/me');
  }, [me.isError, notOrganizer, router]);

  async function logout() {
    await api('/auth/logout', { method: 'POST', body: {} }).catch(() => undefined);
    qc.clear();
    router.replace('/login');
  }

  if (!user || notOrganizer) {
    return (
      <div className="grid min-h-svh place-items-center">
        <Bolt className="h-[50px] w-[28px]" charging />
      </div>
    );
  }

  return (
    <LightningProvider>
    <div className="min-h-svh">
      <header className="sticky top-0 z-20 bg-bg/60 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/events" className="flex items-center gap-2.5 text-xl font-medium tracking-[0.28em]">
            <Bolt />
            lightning
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            {user.role === 'admin' && (
              <Link href="/organisers" className="btn btn-ghost">
                organisers
              </Link>
            )}
            <Link href="/me" className="btn btn-ghost hidden md:inline-flex">
              runner view
            </Link>
            <Link href="/account" className="btn btn-ghost keep-case hidden max-w-[16rem] truncate !normal-case sm:inline-flex">
              {user.email}
            </Link>
            <Link href="/account" className="btn btn-ghost sm:hidden">
              account
            </Link>
            <EffectsToggle />
            <button className="btn btn-ghost" onClick={logout}>
              sign out
            </button>
          </nav>
        </div>
      </header>
      <main className="fade-in mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6">{children}</main>
    </div>
    </LightningProvider>
  );
}
