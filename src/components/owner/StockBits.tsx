import type { ProductRow, StockRow } from '@/lib/api/types';
import { baseUnitOf, formatBaseQty, money, packBase, unitFactor } from '@/lib/format';
import type { Translate } from '@/lib/store';
import type { Unit } from '@/lib/types';

/** "18 pc", "2.5 kg", or null when the product isn't counted. */
export function stockLabel(p: Pick<ProductRow, 'unit'> & { stock_qty?: number | null }, t: Translate) {
  if (p.stock_qty === null || p.stock_qty === undefined) return null;
  return formatBaseQty(Math.max(0, round3(p.stock_qty)), p.unit, t);
}

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

export type StockTone = 'none' | 'out' | 'low' | 'ok';
export function stockTone(p: Pick<StockRow, 'stock_qty' | 'low_stock_at' | 'unit_qty' | 'unit'>): StockTone {
  if (p.stock_qty === null) return 'none';
  if (p.stock_qty <= 0) return 'out';
  const low = p.low_stock_at ?? packBase(p) * 2;
  return p.stock_qty <= low ? 'low' : 'ok';
}

export const TONE = {
  none: { fg: '#64748B', bg: '#F1F5F9' },
  out: { fg: '#B91C1C', bg: '#FEE2E2' },
  low: { fg: '#B45309', bg: '#FEF3C7' },
  ok: { fg: '#15803D', bg: '#DCFCE7' },
} as const;

/** What one selling pack (e.g. 1 kg, 1 pc) cost the shop, from the average buying cost. */
export function costPerPack(p: Pick<StockRow, 'avg_cost' | 'unit_qty' | 'unit'>) {
  return p.avg_cost === null || p.avg_cost === undefined ? null : p.avg_cost * packBase(p);
}

/** Profit on one selling pack and the margin %, or null when the buying cost isn't known. */
export function margin(p: Pick<StockRow, 'avg_cost' | 'unit_qty' | 'unit' | 'price'>) {
  const c = costPerPack(p);
  if (c === null) return null;
  const profit = p.price - c;
  return { cost: c, profit, pct: p.price > 0 ? Math.round((profit / p.price) * 100) : 0 };
}

/** The unit a person thinks in for this product: kg for grams, L for ml, otherwise its own unit. */
export function bigUnit(unit: Unit): { label: string; factor: number } {
  const b = baseUnitOf(unit);
  if (b === 'g') return { label: 'kg', factor: 1000 };
  if (b === 'ml') return { label: 'L', factor: 1000 };
  return { label: unit, factor: 1 };
}

export const stockValue = (rows: StockRow[]) =>
  rows.reduce((sum, p) => sum + (p.stock_qty && p.stock_qty > 0 && p.avg_cost ? p.stock_qty * p.avg_cost : 0), 0);

export { money, unitFactor };

/** India-time date helpers for report ranges. */
export function istToday(offsetDays = 0) {
  const d = new Date(Date.now() + 5.5 * 3600_000 + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function monthStart(offsetMonths = 0) {
  const d = new Date(Date.now() + 5.5 * 3600_000);
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offsetMonths, 1));
  return m.toISOString().slice(0, 10);
}

export function monthEnd(offsetMonths = 0) {
  const d = new Date(Date.now() + 5.5 * 3600_000);
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offsetMonths + 1, 0));
  return m.toISOString().slice(0, 10);
}

export const prettyDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
