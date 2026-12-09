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

export function expressFee(o: { fee_type: 'amount' | 'percent'; fee: number } | null | undefined, itemsTotal: number) {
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

/** '30 min' / '1–2 days' for an urgent option (the shop guarantees it by `minutes`). */
export function expressWindow(o: ExpressOption, t: T): string {
  if (!o.from_minutes) return durationText(o.minutes, t);
  const a = durationText(o.from_minutes, t);
  const b = durationText(o.minutes, t);
  // '1 day' + '2 days' → '1–2 days'; '6 hr' + '1 day' → '6 hr – 1 day'
  const unit = (s: string) => s.replace(/^[\d.]+\s*/, '');
  const num = (s: string) => s.match(/^[\d.]+/)?.[0];
  if (num(a) && num(b) && (unit(a) === unit(b) || unit(a) + 's' === unit(b) || unit(a) === unit(b).replace(/s$/, '')))
    return `${num(a)}–${b}`;
  return `${a} – ${b}`;
}

/**
 * Customer picked a time they need it by (`leadMin` from now). Normal time if the order is ready
 * by then; otherwise the cheapest urgent option that is ready in time (the slowest one that fits).
 * `null` option + ok=false → too soon even for the fastest urgent option.
 */
export function tierFor(leadMin: number, readyIn: number, options: ExpressOption[] | null | undefined): { ok: boolean; option: ExpressOption | null } {
  if (leadMin >= readyIn) return { ok: true, option: null };
  const fit = (options ?? []).filter((o) => o.minutes <= leadMin).sort((a, b) => b.minutes - a.minutes);
  return fit.length ? { ok: true, option: fit[0] } : { ok: false, option: null };
}

/** India calendar day of a timestamp as 'YYYY-MM-DD'. */
export function istDay(d: Date | number = Date.now()): string {
  return new Date(new Date(d).getTime() + 330 * 60_000).toISOString().slice(0, 10);
}
/** 'YYYY-MM-DD' + minutes since midnight, India time → the real instant. */
export function istInstant(day: string, minutes: number): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, minutes) - 330 * 60_000);
}

/** Current time in ms (one place, so screens that price by "how soon" read the clock the same way). */
export const nowMs = () => Date.now();

/** Opening times count only when the owner switched them on (then the shop opens and closes by itself). */
export function activeHours(shop: { hours?: OpeningRange[] | null; hours_auto?: boolean | null } | null | undefined): OpeningRange[] | null {
  return shop?.hours_auto && shop.hours?.length ? shop.hours : null;
}
