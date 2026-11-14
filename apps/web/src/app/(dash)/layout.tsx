'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useMe } from '@/lib/queries';
import { Bolt } from '@/components/bolt';
import { AppHeader } from '@/components/app-header';
import { LightningProvider } from '@/components/lightning';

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
      <AppHeader home="/events" width="max-w-6xl" links={[...(user.role === 'admin' ? [{ href: '/organisers', label: 'organisers' }] : []), { href: '/me', label: 'runner view' }, { href: '/account', label: 'account' }]} onSignOut={logout} />
      <main className="fade-in mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6">{children}</main>
    </div>
    </LightningProvider>
  );
}
