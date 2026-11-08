'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/queries';
import { Bolt } from '@/components/bolt';

/** First run: the owner email set in BOOTSTRAP_ADMIN_EMAIL creates the first admin account. */
export default function SetupPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ['bootstrap'], queryFn: () => api<{ available: boolean }>('/auth/bootstrap'), retry: false });
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const request = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api('/auth/bootstrap/request', { method: 'POST', body: { email } });
      setStep('code');
    });
  };

  const complete = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api('/auth/bootstrap/complete', { method: 'POST', body: { email, code, password } });
      await qc.invalidateQueries({ queryKey: keys.me });
      router.replace('/events');
    });
  };

  return (
    <main className="relative grid min-h-svh place-items-center px-6 py-24">
      <div className="absolute inset-x-0 top-7 text-center text-xl font-medium tracking-[0.28em]">lightning</div>
      <div className="fade-in w-full max-w-[340px] text-center">
        <Bolt className="mx-auto mb-12 h-[50px] w-[28px]" />
        <h1 className="display text-6xl">set up</h1>

        {status.isLoading && <p className="heading mt-10 text-sm">checking</p>}
        {status.isError && <p className="mt-10 text-[15px] font-medium tracking-[0.12em]">{errorMessage(status.error)}</p>}
        {status.data && !status.data.available && (
          <div className="mt-10 space-y-6">
            <p className="text-sm leading-relaxed tracking-[0.1em] text-dim">setup is closed. an organizer account already exists.</p>
            <Link href="/login" className="btn">
              sign in
            </Link>
          </div>
        )}

        {status.data?.available && step === 'email' && (
          <form onSubmit={request} className="mt-10 space-y-6">
            <p className="text-sm leading-relaxed tracking-[0.08em] text-dim">enter the owner email configured on the server. we will send it a code.</p>
            <input className="field text-center text-lg" type="email" required placeholder="owner email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn" disabled={busy}>
              {busy ? 'sending…' : 'send code'}
            </button>
          </form>
        )}

        {status.data?.available && step === 'code' && (
          <form onSubmit={complete} className="mt-10 space-y-5">
            <p className="text-sm leading-relaxed tracking-[0.08em] text-dim">
              if that address is the owner email, a code is on its way. without email delivery configured, find it in the server logs.
            </p>
            <input
              className="field text-center text-2xl tracking-[0.4em]"
              inputMode="numeric"
              maxLength={6}
              required
              placeholder="code"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <input
              className="field text-center text-lg"
              type="password"
              required
              minLength={12}
              autoComplete="new-password"
              placeholder="choose a password (12+)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button className="btn btn-solid" disabled={busy}>
              {busy ? 'creating…' : 'create admin'}
            </button>
          </form>
        )}

        <p className="mt-6 min-h-5 text-[15px] font-medium tracking-[0.12em]" role="alert">
          {error}
        </p>
      </div>
    </main>
  );
}
