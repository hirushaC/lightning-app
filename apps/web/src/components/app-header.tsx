'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Bolt } from './bolt';
import { InstallApp } from './install-app';
import { EffectsToggle } from './lightning';

export interface HeaderLink {
  href: string;
  label: string;
}

/**
 * Shared top bar. From 768 px the links sit inline; below that they fold into one menu button so
 * the bar can never be wider than the screen.
 */
export function AppHeader({
  home,
  links,
  onSignOut,
  width = 'max-w-6xl',
}: {
  home: string;
  links: HeaderLink[];
  onSignOut: () => void;
  width?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const items = (
    <>
      {links.map((l) => (
        <Link key={l.href} href={l.href} className="btn btn-ghost" aria-current={pathname === l.href ? 'page' : undefined}>
          {l.label}
        </Link>
      ))}
      <InstallApp />
      <EffectsToggle className="btn btn-ghost" />
      <button type="button" className="btn btn-ghost" onClick={onSignOut}>
        sign out
      </button>
    </>
  );

  return (
    <header className="sticky top-0 z-20 bg-bg/60 backdrop-blur-md">
      <div ref={wrap} className={`relative mx-auto flex ${width} items-center justify-between gap-3 px-4 py-3 sm:px-6`}>
        <Link href={home} className="flex min-h-11 items-center gap-2.5 text-xl font-medium tracking-[0.2em]">
          <Bolt />
          lightning
        </Link>
        <nav aria-label="main" className="hidden items-center gap-1 md:flex">
          {items}
        </nav>
        <button
          type="button"
          className="btn btn-quiet md:hidden"
          aria-expanded={open}
          aria-controls="main-menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'close' : 'menu'}
        </button>
        {open && (
          <nav id="main-menu" aria-label="main" className="menu-sheet md:hidden">
            {items}
          </nav>
        )}
      </div>
    </header>
  );
}
