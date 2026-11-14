'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { api } from '@/lib/api';
import { Card } from './ui';

/**
 * Rotating QR code for the organiser's screen at the venue. Scanning it with a phone camera opens
 * the runner page with the code attached, which checks them in without sharing a location.
 */
export function VenueCode({ eventId }: { eventId: string }) {
  const code = useQuery({
    queryKey: ['event', eventId, 'qr'],
    queryFn: () => api<{ token: string; windowSeconds: number }>(`/events/${eventId}/qr`),
    // Codes last 30 s and stay valid for a minute more; refresh well inside that.
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  const [image, setImage] = useState<string | null>(null);
  const token = code.data?.token;

  useEffect(() => {
    if (!token) return;
    let live = true;
    QRCode.toDataURL(`${window.location.origin}/me/${eventId}?code=${encodeURIComponent(token)}`, {
      margin: 1,
      width: 560,
      errorCorrectionLevel: 'M',
      color: { dark: '#091843', light: '#fdfcf8' },
    })
      .then((url) => live && setImage(url))
      .catch(() => live && setImage(null));
    return () => {
      live = false;
    };
  }, [token, eventId]);

  const frame = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen())?.catch(() => undefined);

  return (
    <Card title="door qr">
      <div ref={frame} className={`flex flex-col items-center gap-6 text-center ${full ? 'h-full justify-center bg-bg p-8' : ''}`}>
        <div className="grid aspect-square w-[min(100%,440px)] place-items-center rounded-xl bg-fg p-3 shadow-[6px_7px_0_var(--color-ink)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {image ? <img src={image} className="size-full" alt="Check-in code for this event. Runners scan it with their phone camera." width={560} height={560} /> : null}
        </div>
        <p className="display text-3xl sm:text-4xl">scan to check in</p>
        <p className="max-w-md text-[15px] leading-relaxed text-dim">
          runners point their phone camera at the code. no location needed. it changes every 30 seconds, so a photo of
          it stops working quickly. keep this screen on while people arrive.
        </p>
        {typeof document !== 'undefined' && document.fullscreenEnabled && (
          <button type="button" className="btn btn-quiet" onClick={toggleFull}>
            {full ? 'exit full screen' : 'full screen'}
          </button>
        )}
      </div>
    </Card>
  );
}
