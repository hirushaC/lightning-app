/**
 * One place for every date and time the product shows. Everything is rendered in the event's
 * time zone when one is given, lower-cased by the page, and without seconds.
 */
const fmt = (opts: Intl.DateTimeFormatOptions, timeZone?: string) => {
  try {
    return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone });
  } catch {
    // An unknown zone name falls back to the viewer's zone rather than failing the page.
    return new Intl.DateTimeFormat('en-GB', opts);
  }
};

const CLOCK: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: true };
const DAY: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };

/** "9:17 pm" */
export function fmtClock(iso: string, timeZone?: string) {
  return fmt(CLOCK, timeZone).format(new Date(iso)).replace(/\s/g, ' ').toLowerCase();
}

/** "Sun 11 Nov", with the year only when it is not the current one. */
export function fmtDay(iso: string, timeZone?: string) {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return fmt(sameYear ? DAY : { ...DAY, year: 'numeric' }, timeZone).format(d).replace(',', '');
}

/** "Sun 11 Nov, 9:17 pm" */
export function fmtDateTime(iso: string | null | undefined, timeZone?: string) {
  if (!iso) return 'never';
  return `${fmtDay(iso, timeZone)}, ${fmtClock(iso, timeZone)}`;
}

/** A check-in window: "Sun 11 Nov, 9:17 to 10:47 pm", or both ends in full when it spans days. */
export function fmtWindow(opens: string, closes: string, timeZone?: string) {
  if (fmtDay(opens, timeZone) !== fmtDay(closes, timeZone)) return `${fmtDateTime(opens, timeZone)} to ${fmtDateTime(closes, timeZone)}`;
  const a = fmtClock(opens, timeZone);
  const b = fmtClock(closes, timeZone);
  const sameHalf = a.slice(-2) === b.slice(-2);
  return `${fmtDay(opens, timeZone)}, ${sameHalf ? a.slice(0, -3) : a} to ${b}`;
}

/** ISO string to the value of a <input type="datetime-local"> in the browser's zone. */
export function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const fromLocalInput = (value: string) => new Date(value).toISOString();
