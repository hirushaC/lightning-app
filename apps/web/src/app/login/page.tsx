'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/queries';
import { Bolt } from '@/components/bolt';
import { LightningProvider, useLightning } from '@/components/lightning';
import { GoogleSignIn, useSignInConfig } from '@/components/google-signin';
import { LegalLinks } from '@/components/legal';
import { InstallApp } from '@/components/install-app';

type Side = 'runner' | 'organiser';

export default function LoginPage() {
  return (
    <LightningProvider ambient={{ min: 5000, max: 11000, intensity: 0.9 }}>
      <Suspense>
        <Gate />
      </Suspense>
    </LightningProvider>
  );
}

function Gate() {
  const params = useSearchParams();
  const [side, setSide] = useState<Side>(params.get('as') === 'organiser' ? 'organiser' : 'runner');

  return (
    <main className="flex min-h-svh flex-col items-center overflow-x-hidden px-6">
      <div className="pt-7 text-center text-xl font-medium tracking-[0.28em]">lightning</div>

      <div className="fade-in relative z-10 flex w-full max-w-[340px] flex-1 flex-col justify-center py-12 text-center">
        <Bolt className="mx-auto mb-8 h-[50px] w-[28px]" charging />
        <div role="tablist" aria-label="sign in as" className="mb-9 flex justify-center gap-1">
          {(['runner', 'organiser'] as const).map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={side === s}
              aria-current={side === s ? 'page' : undefined}
              className="tab"
              onClick={() => setSide(s)}
            >
              {s === 'runner' ? 'runners' : 'organisers'}
            </button>
          ))}
        </div>
        {side === 'runner' ? <RunnerForm /> : <OrganiserForm />}
        <LegalLinks className="mt-6 flex justify-center gap-4 text-sm text-dim" />
        <InstallApp className="btn btn-ghost mx-auto mt-1" label="install the app" />
        {side === 'organiser' && (
          <Link href="/setup" className="mt-6 inline-block text-sm tracking-[0.2em] underline underline-offset-4">
            owner setup
          </Link>
        )}
      </div>

      {/* Sits in the page flow (not absolutely positioned) so the whole word is always visible. */}
      <div
        aria-hidden
        className="poster-word pointer-events-none shrink-0 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))] text-[clamp(64px,18vw,200px)] opacity-90"
        style={{ lineHeight: 1 }}
      >
        run
      </div>
    </main>
  );
}

/** Google button plus the server round trip; sends staff to the dashboard and runners to their portal. */
function GoogleSection({ side, onNote }: { side: Side; onNote?: (text: string | null) => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const strike = useLightning();
  const config = useSignInConfig();
  const [error, setError] = useState<string | null>(null);

  if (!config.data?.googleClientId) return null;

  async function credential(token: string) {
    setError(null);
    onNote?.(null);
    try {
      const r = await api<{ user: { role: string } }>('/auth/google', { method: 'POST', body: { credential: token } });
      strike({ intensity: 1.4, x: 0.5 });
      await qc.invalidateQueries({ queryKey: keys.me });
      setTimeout(() => router.replace(r.user.role === 'participant' ? '/me' : '/events'), 450);
    } catch (err) {
      // The server does not know which tab was used; say the right thing for an organiser.
      if (side === 'organiser' && err instanceof ApiError && err.code === 'not_registered') {
        setError("this google account isn't an organiser yet. ask an admin to add it on the organisers page.");
      } else {
        setError(errorMessage(err));
      }
    }
  }

  return (
    <div>
      <GoogleSignIn clientId={config.data.googleClientId} onCredential={credential} onError={setError} />
      <p className="mt-5 min-h-5 text-[15px] font-medium tracking-[0.04em]" role="alert">
        {error}
      </p>
    </div>
  );
}

function useShake() {
  const [n, setN] = useState(0);
  return { key: n, className: n ? 'shake' : '', shake: () => setN((v) => v + 1) };
}

function OrganiserForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const strike = useLightning();
  const shake = useShake();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/auth/login', { method: 'POST', body: { email, password } });
      strike({ intensity: 1.4, x: 0.5 });
      await qc.invalidateQueries({ queryKey: keys.me });
      setTimeout(() => router.replace('/events'), 450);
    } catch (err) {
      setError(errorMessage(err));
      shake.shake();
      setBusy(false);
    }
  }

  const config = useSignInConfig();
  const [showPassword, setShowPassword] = useState(false);
  const googleOn = !!config.data?.googleClientId;

  if (googleOn && !showPassword) {
    return (
      <div>
        <p className="mb-6 text-sm leading-relaxed tracking-[0.04em] text-dim">use the google account for the email an admin added.</p>
        <GoogleSection side="organiser" />
        <button type="button" className="btn btn-ghost mx-auto mt-2 block" onClick={() => setShowPassword(true)}>
          use a password instead
        </button>
      </div>
    );
  }

  return (
    <form key={shake.key} onSubmit={submit} className={shake.className}>
      <label className="field-label" htmlFor="org-email">email</label>
      <input id="org-email" className="field block text-lg" type="email" autoComplete="username" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <label className="field-label mt-5" htmlFor="org-password">password</label>
      <input id="org-password" className="field block text-lg" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="submit" disabled={busy} className="btn btn-solid btn-lg mt-7 w-full">
        {busy ? 'signing in…' : 'sign in'}
      </button>
      {googleOn && (
        <button type="button" className="btn btn-ghost mx-auto mt-3 block" onClick={() => setShowPassword(false)}>
          use google instead
        </button>
      )}
      <p className="mt-5 min-h-5 text-[15px] font-medium" role="alert">
        {error}
      </p>
    </form>
  );
}

function RunnerForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const strike = useLightning();
  const shake = useShake();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function request(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ message: string; devCode?: string }>('/auth/otp/request', { method: 'POST', body: { email } });
      setStep('code');
      if (r.devCode) {
        setCode(r.devCode);
        setNote('demo account: your code is filled in.');
      } else {
        setNote('if this email is registered, a 6-digit code is on its way.');
      }
    } catch (err) {
      setError(errorMessage(err));
      shake.shake();
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/auth/otp/verify', { method: 'POST', body: { email, code } });
      strike({ intensity: 1.4, x: 0.5 });
      await qc.invalidateQueries({ queryKey: keys.me });
      setTimeout(() => router.replace('/me'), 450);
    } catch (err) {
      setError(errorMessage(err));
      shake.shake();
      setBusy(false);
    }
  }

  const config = useSignInConfig();
  const googleOn = !!config.data?.googleClientId;
  const codesOn = config.data ? config.data.emailCodes || !googleOn : true;

  if (googleOn && !codesOn) {
    return (
      <div>
        <p className="mb-6 text-sm leading-relaxed tracking-[0.04em] text-dim">use the google account for the email you registered with.</p>
        <GoogleSection side="runner" />
      </div>
    );
  }

  return step === 'email' ? (
    <form key={shake.key} onSubmit={request} className={shake.className}>
      {googleOn && (
        <>
          <GoogleSection side="runner" />
          <p className="mb-4 text-sm tracking-[0.2em] text-dim">or get a code by email</p>
        </>
      )}
      <p className="mb-6 text-[15px] leading-relaxed text-dim">use the email you registered with on the google form. we&apos;ll send a 6-digit code.</p>
      <label className="field-label" htmlFor="runner-email">email</label>
      <input id="runner-email" className="field block text-lg" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="submit" disabled={busy} className="btn btn-solid btn-lg mt-7 w-full">
        {busy ? 'sending…' : 'send my code'}
      </button>
      <p className="mt-5 min-h-5 text-[15px] font-medium" role="alert">
        {error}
      </p>
    </form>
  ) : (
    <form key={shake.key} onSubmit={verify} className={shake.className}>
      <p className="mb-6 text-sm leading-relaxed tracking-[0.04em] text-dim" aria-live="polite">
        {note}
      </p>
      <label className="field-label text-center" htmlFor="runner-code">6-digit code</label>
      <input
        id="runner-code"
        className="field mx-auto block max-w-[220px] text-center text-3xl tracking-[0.4em]"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="000000"
        required
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
      />
      <button type="submit" disabled={busy || code.length !== 6} className="btn btn-solid btn-lg mt-7 w-full">
        {busy ? 'checking…' : "i'm in"}
      </button>
      <button type="button" className="btn btn-ghost mx-auto mt-3 block" onClick={() => (setStep('email'), setCode(''), setError(null))}>
        use a different email
      </button>
      <p className="mt-5 min-h-5 text-[15px] font-medium" role="alert">
        {error}
      </p>
    </form>
  );
}
