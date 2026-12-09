import type { ExpressOption, OpeningRange } from './api/types';

/** Shop times are India time. 'HH:MM' → '6:00 AM'. */
export function fmtTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const ap = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ap}`;
}

export const hoursText = (ranges: OpeningRange[] | null | undefined) => (ranges ?? []).map((r) => `${fmtTime(r.from)} – ${fmtTime(r.to)}`).join(', ');

const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Minutes since midnight, India time. */
export function istMinutes(d = new Date()) {
  const ist = new Date(d.getTime() + 330 * 60_000);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}
export function inHours(ranges: OpeningRange[] | null | undefined, at = istMinutes()) {
  return (ranges ?? []).some(({ from, to }) => {
    const a = minutesOf(from);
    const b = minutesOf(to);
    return a < b ? at >= a && at < b : at >= a || at < b;
  });
}

type T = (k: never, v?: Record<string, string | number>) => string;
/** 30 → '30 min', 120 → '2 hr', 1440 → '1 day', 2880 → '2 days'. */
export function durationText(min: number, t: T): string {
  const tt = t as unknown as (k: string, v?: Record<string, string | number>) => string;
  if (min < 60) return tt('durMin', { n: min });
  if (min < 1440 || min % 1440 !== 0) {
    const h = Math.round((min / 60) * 10) / 10;
    return tt('durHr', { n: h });
  }
  const d = min / 1440;
  return d === 1 ? tt('durDay') : tt('durDays', { n: d });
}

export function expressFee(o: ExpressOption | null | undefined, itemsTotal: number) {
  if (!o) return 0;
  return Math.round((o.fee_type === 'percent' ? (itemsTotal * o.fee) / 100 : o.fee) * 100) / 100;
}

/** Common choices for "ready in" / urgent times. */
export const DURATIONS = [30, 60, 120, 180, 360, 1440, 2880, 4320, 10080];

/** India date-time for a timestamp, e.g. 'Fri 12 Dec, 4:30 PM'. */
export function whenText(iso: string | Date): string {
  const d = new Date(iso);
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/**
 * Pickup times a customer can choose: from when the order can be ready (`needMin` from now,
 * rounded up to the half hour), every hour, inside the shop's opening times if it has them.
 */
export function pickupSlots(needMin: number, hours: OpeningRange[] | null | undefined, count = 10): string[] {
  const step = 30 * 60_000;
  let t = Math.ceil((Date.now() + Math.max(needMin, 30) * 60_000) / step) * step;
  const out: string[] = [];
  for (let i = 0; i < 24 * 14 && out.length < count; i++, t += 60 * 60_000) {
    const d = new Date(t);
    if (hours?.length && !inHours(hours, istMinutes(d))) continue;
    out.push(d.toISOString());
  }
  return out;
}
