'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useMe } from '@/lib/queries';
import { Bolt } from '@/components/bolt';

/** Sends organisers to the dashboard, runners to their portal, everyone else to sign in. */
export default function Home() {
  const router = useRouter();
  const me = useMe();
  useEffect(() => {
    if (me.isError) router.replace('/login');
    else if (me.data) router.replace(me.data.role === 'participant' ? '/me' : '/events');
  }, [me.data, me.isError, router]);
  return (
    <div className="grid min-h-svh place-items-center">
      <Bolt className="h-[50px] w-[28px]" charging />
    </div>
  );
}
