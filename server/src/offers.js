import { z } from 'zod';

/**
 * Product offers set by shop owners. The same maths runs in the app (src/lib/offers.ts) so
 * customers see the price they will pay; the server's result is the one that counts.
 *   percent  — e.g. 10% off
 *   bogo     — buy `buy`, get `get` free (counted in packs, e.g. buy 1 get 1)
 *   qty_off  — ₹`amount` off for every `min_qty` packs (e.g. take 12, get ₹5 off)
 * `ends` (YYYY-MM-DD, optional): last day of the offer.
 */
const ends = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();

export const offerSchema = z
  .discriminatedUnion('type', [
    z.object({ type: z.literal('percent'), percent: z.number().min(1).max(90), ends }).strict(),
    z.object({ type: z.literal('bogo'), buy: z.number().int().min(1).max(50), get: z.number().int().min(1).max(50), ends }).strict(),
    z.object({ type: z.literal('qty_off'), min_qty: z.number().int().min(2).max(1000), amount: z.number().positive().max(100_000), ends }).strict(),
  ])
  .nullable();

export function offerActive(offer, today = new Date().toISOString().slice(0, 10)) {
  return !!offer && (!offer.ends || offer.ends >= today);
}

/** Price of `packs` packs (may be fractional for loose goods) after the offer. */
export function priceWithOffer(price, packs, offer) {
  const full = price * packs;
  if (!offerActive(offer)) return { total: full, saved: 0 };
  let saved = 0;
  if (offer.type === 'percent') saved = (full * offer.percent) / 100;
  else if (offer.type === 'bogo') saved = Math.floor(packs / (offer.buy + offer.get)) * offer.get * price;
  else if (offer.type === 'qty_off') saved = Math.floor(packs / offer.min_qty) * offer.amount;
  saved = Math.min(full, Math.max(0, saved));
  return { total: full - saved, saved };
}
