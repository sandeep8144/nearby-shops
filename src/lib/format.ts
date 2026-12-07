import type { LangCode } from '@/i18n/languages';
import { dictItem } from './catalog';
import type { LocalizedName, Unit } from './types';
import { type Offer, priceWithOffer } from './offers';

type Priced = { price: number; unit_qty: number; unit: Unit };

export const CURRENCY = '₹';

export function money(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return `${CURRENCY}${Number.isInteger(rounded) ? rounded : rounded.toFixed(2)}`;
}

/** How many base units (g, ml, piece) one `unit` holds. */
export function unitFactor(unit: Unit): number {
  return unit === 'kg' || unit === 'l' ? 1000 : 1;
}

export function baseUnitOf(unit: Unit): 'g' | 'ml' | Unit {
  if (unit === 'kg' || unit === 'g') return 'g';
  if (unit === 'l' || unit === 'ml') return 'ml';
  return unit;
}

export function isMeasured(unit: Unit) {
  return unit === 'kg' || unit === 'g' || unit === 'l' || unit === 'ml';
}

type T = (k: 'unit_pc' | 'unit_dozen' | 'unit_pack') => string;

export function unitLabel(unit: Unit, t: T): string {
  switch (unit) {
    case 'l':
      return 'L';
    case 'pc':
      return t('unit_pc');
    case 'dozen':
      return t('unit_dozen');
    case 'pack':
      return t('unit_pack');
    default:
      return unit;
  }
}

/** "1 kg", "500 g", "dozen", "2 pack" */
export function packLabel(unitQty: number, unit: Unit, t: T): string {
  const u = unitLabel(unit, t);
  if (!isMeasured(unit) && unitQty === 1) return u;
  return `${unitQty} ${u}`;
}

/** Base quantity of one priced pack, e.g. 1 kg → 1000 (g). */
export function packBase(p: Pick<Priced, 'unit_qty' | 'unit'>): number {
  return p.unit_qty * unitFactor(p.unit);
}

/** Cart step: weights/volumes of 1 kg/L or more step by 250; everything else by one pack. */
export function cartStep(p: Pick<Priced, 'unit_qty' | 'unit'>): number {
  const base = packBase(p);
  if (isMeasured(p.unit) && base >= 1000) return 250;
  return base;
}

/** Price of `baseQty` after the product's offer (if any). */
export function lineTotal(p: Priced & { offer?: Offer | null }, baseQty: number): number {
  return priceWithOffer(p.price, baseQty / packBase(p), p.offer, p).total;
}

/** What the customer saves on `baseQty` thanks to the product's offer. */
export function lineSaved(p: Priced & { offer?: Offer | null }, baseQty: number): number {
  return priceWithOffer(p.price, baseQty / packBase(p), p.offer, p).saved;
}

export function formatBaseQty(baseQty: number, unit: Unit, t: T): string {
  const b = baseUnitOf(unit);
  if (b === 'g') return baseQty >= 1000 ? `${trim(baseQty / 1000)} kg` : `${baseQty} g`;
  if (b === 'ml') return baseQty >= 1000 ? `${trim(baseQty / 1000)} L` : `${baseQty} ml`;
  return `${baseQty} ${unitLabel(unit, t)}`;
}

function trim(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '');
}

export function localName(names: LocalizedName, lang: LangCode, dictKey?: string, primary?: LangCode): string {
  return (
    names[lang] ||
    dictItem(dictKey)?.names[lang] ||
    (primary && names[primary]) ||
    names.en ||
    Object.values(names).find(Boolean) ||
    ''
  );
}

export function todayISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return toISODate(d);
}

export function toISODate(d: Date): string {
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function daysUntil(iso?: string): number | undefined {
  if (!iso) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86400000);
}

export function timeAgo(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(ts).toLocaleDateString();
}

export function uid(prefix = ''): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
