'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/queries';
import { Bolt } from '@/components/bolt';

export default function LoginPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const setup = useQuery({ queryKey: ['bootstrap'], queryFn: () => api<{ available: boolean }>('/auth/bootstrap'), retry: false });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/auth/login', { method: 'POST', body: { email, password } });
      await qc.invalidateQueries({ queryKey: keys.me });
      router.replace('/events');
    } catch (err) {
      setError(errorMessage(err));
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative grid min-h-svh place-items-center overflow-hidden px-6 py-24">
      <div className="absolute inset-x-0 top-7 text-center text-xl font-medium tracking-[0.28em]">lightning</div>

      <form key={shake} onSubmit={submit} className={`fade-in relative z-10 w-full max-w-[340px] text-center ${shake ? 'shake' : ''}`}>
        <Bolt className="mx-auto mb-14 h-[50px] w-[28px]" />
        <p className="heading mb-8 text-sm">organizers</p>
        <input
          className="field mx-auto block max-w-[260px] text-center text-lg"
          type="email"
          autoComplete="username"
          placeholder="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="field mx-auto mt-3 block max-w-[260px] text-center text-lg"
          type="password"
          autoComplete="current-password"
          placeholder="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit" disabled={busy} className="btn mx-auto mt-7 px-8 text-[13px] tracking-[0.26em]">
          {busy ? 'entering…' : 'enter'}
        </button>
        <p className="mt-7 min-h-5 text-[15px] font-medium tracking-[0.2em]" role="alert">
          {error}
        </p>
        {setup.data?.available ? (
          <Link href="/setup" className="mt-6 inline-block text-xs tracking-[0.2em] underline underline-offset-4">
            first time here? set up the owner account
          </Link>
        ) : (
          <p className="mt-6 text-xs tracking-[0.2em] text-dim">participants check in with the lightning app</p>
        )}
      </form>

      <div aria-hidden className="poster-word pointer-events-none absolute -bottom-[0.18em] left-1/2 -translate-x-1/2 text-[34vw] opacity-90 sm:text-[22vw]">
        run
      </div>

    </main>
  );
}
