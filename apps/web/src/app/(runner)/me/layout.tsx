'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useMe } from '@/lib/queries';
import { Bolt } from '@/components/bolt';
import { LightningProvider } from '@/components/lightning';

/** The runner side of the portal. Any signed-in account can see its own registrations here. */
export default function RunnerLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const user = me.data;

  useEffect(() => {
    if (me.isError) router.replace('/login');
  }, [me.isError, router]);

  async function logout() {
    await api('/auth/logout', { method: 'POST', body: {} }).catch(() => undefined);
    qc.clear();
    router.replace('/login');
  }

  if (!user) {
    return (
      <div className="grid min-h-svh place-items-center">
        <Bolt className="h-[50px] w-[28px]" charging />
      </div>
    );
  }

  const staff = user.role === 'organizer' || user.role === 'admin';
  return (
    <LightningProvider ambient={{ min: 14000, max: 26000, intensity: 0.6 }}>
      <div className="min-h-svh">
        <header className="sticky top-0 z-20 bg-bg/60 backdrop-blur-md">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <Link href="/me" className="flex items-center gap-2.5 text-xl font-medium tracking-[0.28em]">
              <Bolt />
              lightning
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              {staff && (
                <Link href="/events" className="btn btn-ghost">
                  dashboard
                </Link>
              )}
              <button className="btn btn-ghost" onClick={logout}>
                sign out
              </button>
            </nav>
          </div>
        </header>
        <main className="fade-in mx-auto max-w-3xl px-4 pb-24 pt-6 sm:px-6">{children}</main>
      </div>
    </LightningProvider>
  );
}
