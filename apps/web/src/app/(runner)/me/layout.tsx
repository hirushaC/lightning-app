'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useMe } from '@/lib/queries';
import { Bolt } from '@/components/bolt';
import { AppHeader } from '@/components/app-header';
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
    <LightningProvider>
      <div className="min-h-svh">
        <AppHeader home="/me" width="max-w-3xl" links={staff ? [{ href: '/events', label: 'dashboard' }] : []} onSignOut={logout} />
        <main className="fade-in mx-auto max-w-3xl px-4 pb-24 pt-6 sm:px-6">{children}</main>
      </div>
    </LightningProvider>
  );
}
