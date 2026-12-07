import type { Translate } from './store';
import type { Unit } from './types';

/**
 * Product offers set by shop owners. Same maths as the server (server/src/offers.js), which
 * prices the actual order.
 */
export type Offer =
  | { type: 'percent'; percent: number; ends?: string | null }
  | { type: 'bogo'; buy: number; get: number; ends?: string | null }
  | { type: 'qty_off'; min_qty: number; amount: number; ends?: string | null }
  /** Buy at least `min` `unit` → `value`% off the line, or ₹`value` off for every `min` bought. */
  | { type: 'bulk'; min: number; unit: Unit; off: 'percent' | 'amount'; value: number; ends?: string | null };

export type Pack = { unit: Unit; unit_qty: number };
const factor = (u: Unit) => (u === 'kg' || u === 'l' ? 1000 : 1);
export const unitKind = (u: Unit) => (u === 'kg' || u === 'g' ? 'g' : u === 'l' || u === 'ml' ? 'ml' : u);

function bulkSaved(full: number, packs: number, offer: Extract<Offer, { type: 'bulk' }>, pack?: Pack) {
  if (!pack || unitKind(pack.unit) !== unitKind(offer.unit)) return 0;
  const bought = packs * pack.unit_qty * factor(pack.unit);
  const min = offer.min * factor(offer.unit);
  if (!(min > 0) || bought + 1e-6 < min) return 0;
  return offer.off === 'percent' ? (full * offer.value) / 100 : Math.floor(bought / min + 1e-6) * offer.value;
}

const today = () => new Date().toISOString().slice(0, 10);

export function offerActive(offer: Offer | null | undefined): offer is Offer {
  return !!offer && (!offer.ends || offer.ends >= today());
}

/** Price of `packs` packs after the offer, and how much the customer saves. `pack` is needed for bulk offers. */
export function priceWithOffer(price: number, packs: number, offer: Offer | null | undefined, pack?: Pack) {
  const full = price * packs;
  if (!offerActive(offer)) return { total: full, saved: 0 };
  let saved = 0;
  if (offer.type === 'percent') saved = (full * offer.percent) / 100;
  else if (offer.type === 'bogo') saved = Math.floor(packs / (offer.buy + offer.get)) * offer.get * price;
  else if (offer.type === 'qty_off') saved = Math.floor(packs / offer.min_qty) * offer.amount;
  else saved = bulkSaved(full, packs, offer, pack);
  saved = Math.min(full, Math.max(0, saved));
  return { total: full - saved, saved };
}

/** Short badge text, e.g. "10% OFF", "BUY 1 GET 1", "12 FOR ₹5 OFF". */
export function offerBadge(offer: Offer, t: Translate): string {
  if (offer.type === 'percent') return t('offerPercent', { n: trim(offer.percent) });
  if (offer.type === 'bogo') return t('offerBogo', { buy: offer.buy, get: offer.get });
  if (offer.type === 'qty_off') return t('offerQty', { n: offer.min_qty, amount: trim(offer.amount) });
  const q = `${trim(offer.min)} ${unitShort(offer.unit, t)}`;
  return offer.off === 'percent' ? t('offerBulkPct', { q, n: trim(offer.value) }) : t('offerBulkAmt', { q, amount: trim(offer.value) });
}

const unitShort = (u: Unit, t: Translate) => (u === 'l' ? 'L' : u === 'pc' || u === 'dozen' || u === 'pack' ? t(`unit_${u}`) : u);

const trim = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, ''));
