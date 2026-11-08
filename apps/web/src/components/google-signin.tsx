'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface SignInConfig {
  googleClientId: string | null;
  emailCodes: boolean;
}

export const useSignInConfig = () =>
  useQuery({ queryKey: ['auth-config'], queryFn: () => api<SignInConfig>('/auth/config'), staleTime: 5 * 60_000, retry: 1 });

interface GoogleGlobal {
  accounts: {
    id: {
      initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; auto_select?: boolean }) => void;
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
    };
  };
}

let scriptPromise: Promise<void> | null = null;
function loadGoogleScript(): Promise<void> {
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error('Google sign-in could not be loaded'));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/** Google's own "continue with Google" button. The credential it returns is verified on the server. */
export function GoogleSignIn({ clientId, onCredential, onError }: { clientId: string; onCredential: (credential: string) => void; onError: (message: string) => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const latest = useRef({ onCredential, onError });
  latest.current = { onCredential, onError };
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    loadGoogleScript()
      .then(() => {
        const g = (window as unknown as { google?: GoogleGlobal }).google;
        if (!live || !g || !holder.current) return;
        g.accounts.id.initialize({ client_id: clientId, callback: (r) => latest.current.onCredential(r.credential) });
        g.accounts.id.renderButton(holder.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 260 });
        setReady(true);
      })
      .catch((e: Error) => live && latest.current.onError(e.message));
    return () => {
      live = false;
    };
  }, [clientId]);

  return (
    <div className="mx-auto flex min-h-[44px] justify-center" aria-busy={!ready}>
      <div ref={holder} />
    </div>
  );
}
