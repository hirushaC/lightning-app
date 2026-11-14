'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

/** Chrome, Edge and Android browsers fire this when the site can be installed; it is not in lib.dom yet. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// The event can fire before any component mounts, so it is captured at module level.
let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    emit();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

type Platform = 'ios' | 'android' | 'desktop';
function platform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch points tell them apart.
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/android/i.test(ua)) return 'android';
  return 'desktop';
}

const STEPS: Record<Platform, string[]> = {
  ios: ['open this page in safari.', 'tap the share button (the square with an arrow).', 'choose "add to home screen", then "add".'],
  android: ['open your browser menu (the three dots).', 'choose "install app" or "add to home screen".'],
  desktop: [
    'in chrome or edge, click the install icon at the right of the address bar.',
    'in safari on a mac, choose file, then "add to dock".',
  ],
};

/**
 * "Install app" control. Uses the browser's own install prompt where there is one, and shows
 * short steps where there is not (iOS Safari has no prompt). Renders nothing once installed.
 */
export function InstallApp({ className, label = 'install app' }: { className?: string; label?: string }) {
  const canPrompt = useSyncExternalStore(subscribe, () => deferred !== null, () => false);
  const wasInstalled = useSyncExternalStore(subscribe, () => installed, () => false);
  const [mounted, setMounted] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [help, setHelp] = useState<Platform | null>(null);

  useEffect(() => {
    setMounted(true);
    setStandalone(isStandalone());
  }, []);

  useEffect(() => {
    if (!help) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setHelp(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [help]);

  if (!mounted || standalone || wasInstalled) return null;

  async function install() {
    if (deferred) {
      const event = deferred;
      await event.prompt();
      const choice = await event.userChoice.catch(() => null);
      // A prompt can only be used once; the browser fires a new event if it can be shown again.
      deferred = null;
      if (choice?.outcome === 'accepted') installed = true;
      emit();
      return;
    }
    setHelp(platform());
  }

  return (
    <>
      <button type="button" className={className ?? 'btn btn-ghost'} onClick={install} aria-haspopup={canPrompt ? undefined : 'dialog'}>
        {label}
      </button>
      {help && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/60 sm:items-center sm:p-4" onClick={() => setHelp(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-title"
            className="sheet-in w-full max-w-md rounded-t-[22px] border border-fg bg-ink p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-left sm:rounded-[22px]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="install-title" className="display text-3xl">
              add lightning to your home screen
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed">it opens full screen like an app, with one tap to check in.</p>
            <ol className="mt-5 space-y-3 text-[16px] leading-relaxed">
              {STEPS[help].map((s, i) => (
                <li key={s} className="flex gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-fg text-sm font-semibold text-ink">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
            <button type="button" className="btn btn-solid mt-6 w-full" autoFocus onClick={() => setHelp(null)}>
              got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** Registers the service worker that gives the installed app an offline screen. Production only. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const register = () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    if (document.readyState === 'complete') register();
    else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, []);
  return null;
}
