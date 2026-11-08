import { hmac, safeEqualHex } from '../auth/crypto';

/** A code is valid for this long; the organiser's screen shows a fresh one each window. */
export const QR_WINDOW_SECONDS = 30;
/** How many past windows a scanned code may still belong to (covers the walk from screen to phone). */
const QR_GRACE_WINDOWS = 2;

const windowOf = (now: Date) => Math.floor(now.getTime() / 1000 / QR_WINDOW_SECONDS);
const sign = (secret: string, eventId: string, window: number) => hmac(secret, `qr:${eventId}:${window}`).slice(0, 24);

/** Rotating, signed code the organiser displays at the venue. It carries no personal data. */
export function qrToken(secret: string, eventId: string, now = new Date()): string {
  const w = windowOf(now);
  return `${w}.${sign(secret, eventId, w)}`;
}

export function verifyQrToken(secret: string, eventId: string, token: string, now = new Date()): boolean {
  const [w, mac] = token.split('.');
  const window = Number(w);
  if (!mac || !Number.isInteger(window)) return false;
  const current = windowOf(now);
  if (window > current || current - window > QR_GRACE_WINDOWS) return false;
  const want = sign(secret, eventId, window);
  return mac.length === want.length && safeEqualHex(Buffer.from(mac).toString('hex'), Buffer.from(want).toString('hex'));
}
