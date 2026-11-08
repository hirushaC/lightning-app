'use client';

import { useEffect, useState } from 'react';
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
      width: 280,
      errorCorrectionLevel: 'M',
      color: { dark: '#091843', light: '#fdfcf8' },
    })
      .then((url) => live && setImage(url))
      .catch(() => live && setImage(null));
    return () => {
      live = false;
    };
  }, [token, eventId]);

  return (
    <Card title="venue code">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        <div className="grid size-[280px] max-w-full place-items-center rounded bg-fg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {image ? <img src={image} alt="Check-in code for this event. Runners scan it with their phone camera." width={280} height={280} /> : null}
        </div>
        <p className="max-w-sm text-sm leading-relaxed tracking-[0.06em] text-dim">
          show this on a screen at the venue. runners scan it with their phone camera to check in without sharing their
          location. the code changes every 30 seconds, so a photo of it stops working quickly. keep this page open while
          people arrive.
        </p>
      </div>
    </Card>
  );
}
