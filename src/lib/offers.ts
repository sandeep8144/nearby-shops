import type { Translate } from './store';

/**
 * Product offers set by shop owners. Same maths as the server (server/src/offers.js), which
 * prices the actual order.
 */
export type Offer =
  | { type: 'percent'; percent: number; ends?: string | null }
  | { type: 'bogo'; buy: number; get: number; ends?: string | null }
  | { type: 'qty_off'; min_qty: number; amount: number; ends?: string | null };

const today = () => new Date().toISOString().slice(0, 10);

export function offerActive(offer: Offer | null | undefined): offer is Offer {
  return !!offer && (!offer.ends || offer.ends >= today());
}

/** Price of `packs` packs after the offer, and how much the customer saves. */
export function priceWithOffer(price: number, packs: number, offer: Offer | null | undefined) {
  const full = price * packs;
  if (!offerActive(offer)) return { total: full, saved: 0 };
  let saved = 0;
  if (offer.type === 'percent') saved = (full * offer.percent) / 100;
  else if (offer.type === 'bogo') saved = Math.floor(packs / (offer.buy + offer.get)) * offer.get * price;
  else saved = Math.floor(packs / offer.min_qty) * offer.amount;
  saved = Math.min(full, Math.max(0, saved));
  return { total: full - saved, saved };
}

/** Short badge text, e.g. "10% OFF", "BUY 1 GET 1", "12 FOR ₹5 OFF". */
export function offerBadge(offer: Offer, t: Translate): string {
  if (offer.type === 'percent') return t('offerPercent', { n: trim(offer.percent) });
  if (offer.type === 'bogo') return t('offerBogo', { buy: offer.buy, get: offer.get });
  return t('offerQty', { n: offer.min_qty, amount: trim(offer.amount) });
}

const trim = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, ''));
