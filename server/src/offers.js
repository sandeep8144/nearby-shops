import { z } from 'zod';

/**
 * Product offers set by shop owners. The same maths runs in the app (src/lib/offers.ts) so
 * customers see the price they will pay; the server's result is the one that counts.
 *   percent  — e.g. 10% off
 *   bogo     — buy `buy`, get `get` free (counted in packs, e.g. buy 1 get 1)
 *   qty_off  — ₹`amount` off for every `min_qty` packs (e.g. take 12, get ₹5 off)
 *   bulk     — buy at least `min` `unit` (kg, g, l, ml, pc, dozen, pack), then either `value`% off
 *              the whole line, or ₹`value` off for every `min` bought (e.g. 10 kg+ 2% off;
 *              ₹5 off every 100 g). `unit` must be of the product's kind (weight / volume / count).
 * `ends` (YYYY-MM-DD, optional): last day of the offer.
 */
const ends = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();

export const offerSchema = z
  .discriminatedUnion('type', [
    z.object({ type: z.literal('percent'), percent: z.number().min(1).max(90), ends }).strict(),
    z.object({ type: z.literal('bogo'), buy: z.number().int().min(1).max(50), get: z.number().int().min(1).max(50), ends }).strict(),
    z.object({ type: z.literal('qty_off'), min_qty: z.number().int().min(2).max(1000), amount: z.number().positive().max(100_000), ends }).strict(),
    z
      .object({
        type: z.literal('bulk'),
        min: z.number().positive().max(100_000),
        unit: z.enum(['kg', 'g', 'l', 'ml', 'pc', 'dozen', 'pack']),
        off: z.enum(['percent', 'amount']),
        value: z.number().positive().max(100_000),
        ends,
      })
      .strict()
      .refine((o) => o.off !== 'percent' || o.value <= 90, { message: 'percent_too_high' }),
  ])
  .nullable();

export function offerActive(offer, today = new Date().toISOString().slice(0, 10)) {
  return !!offer && (!offer.ends || offer.ends >= today);
}

const factor = (u) => (u === 'kg' || u === 'l' ? 1000 : 1);
const kindOf = (u) => (u === 'kg' || u === 'g' ? 'g' : u === 'l' || u === 'ml' ? 'ml' : u);

/** Discount of a `bulk` offer on `packs` packs of a product sold per `pack` ({unit, unit_qty}). */
function bulkSaved(full, packs, offer, pack) {
  if (!pack || kindOf(pack.unit) !== kindOf(offer.unit)) return 0;
  const bought = packs * Number(pack.unit_qty) * factor(pack.unit);
  const min = offer.min * factor(offer.unit);
  if (!(min > 0) || bought + 1e-6 < min) return 0;
  return offer.off === 'percent' ? (full * offer.value) / 100 : Math.floor(bought / min + 1e-6) * offer.value;
}

/**
 * Price of `packs` packs (may be fractional for loose goods) after the offer.
 * `pack` ({unit, unit_qty}) is needed for `bulk` offers, which count real kg / g / L / pieces.
 */
export function priceWithOffer(price, packs, offer, pack) {
  const full = price * packs;
  if (!offerActive(offer)) return { total: full, saved: 0 };
  let saved = 0;
  if (offer.type === 'percent') saved = (full * offer.percent) / 100;
  else if (offer.type === 'bogo') saved = Math.floor(packs / (offer.buy + offer.get)) * offer.get * price;
  else if (offer.type === 'qty_off') saved = Math.floor(packs / offer.min_qty) * offer.amount;
  else if (offer.type === 'bulk') saved = bulkSaved(full, packs, offer, pack);
  saved = Math.min(full, Math.max(0, saved));
  return { total: full - saved, saved };
}
