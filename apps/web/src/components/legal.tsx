import Link from 'next/link';
import type { ReactNode } from 'react';

export function LegalLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="legal" className={className ?? 'flex justify-center gap-4 text-sm tracking-[0.2em] text-dim'}>
      <Link href="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4">
        privacy
      </Link>
      <Link href="/terms" className="inline-flex min-h-11 items-center underline underline-offset-4">
        terms
      </Link>
    </nav>
  );
}

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-6 pb-24 pt-10">
      <Link href="/login" className="btn btn-ghost -ml-2">
        ← back
      </Link>
      <h1 className="display mt-4 text-[clamp(44px,10vw,88px)]">{title}</h1>
      <div className="keep-case mt-8 space-y-5 text-[16px] leading-relaxed tracking-[0.02em] [&_h2]:mt-10 [&_h2]:text-[13px] [&_h2]:font-medium [&_h2]:uppercase [&_h2]:tracking-[0.24em] [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </div>
      <LegalLinks className="mt-14 flex gap-4 text-sm tracking-[0.2em] text-dim" />
    </main>
  );
}
