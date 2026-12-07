import type { PublicShop } from './api/types';

/**
 * Delivery fee — the same formula as the server (server/src/delivery.js):
 * per-km rate × distance (rounded up to the rupee), never below the minimum.
 */
export function deliveryQuote(shop: Pick<PublicShop, 'delivery_enabled' | 'delivery_per_km' | 'delivery_min_fee' | 'delivery_max_km'>, meters: number) {
  const km = meters / 1000;
  const perKm = shop.delivery_per_km ?? 10;
  const min = shop.delivery_min_fee ?? 10;
  const maxKm = shop.delivery_max_km ?? 3;
  return {
    available: !!shop.delivery_enabled && km <= maxKm,
    tooFar: !!shop.delivery_enabled && km > maxKm,
    km: Math.round(km * 100) / 100,
    fee: Math.max(min, Math.ceil(km * perKm)),
  };
}

/** UPI payment link that opens PhonePe / Google Pay / Paytm / any UPI app with the amount filled in. */
export function upiLink(app: 'any' | 'phonepe' | 'gpay' | 'paytm', o: { upi: string; name: string; amount: number; note: string }) {
  const qs = `pa=${encodeURIComponent(o.upi)}&pn=${encodeURIComponent(o.name)}&am=${o.amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(o.note)}`;
  switch (app) {
    case 'phonepe':
      return `phonepe://pay?${qs}`;
    case 'gpay':
      return `tez://upi/pay?${qs}`;
    case 'paytm':
      return `paytmmp://pay?${qs}`;
    default:
      return `upi://pay?${qs}`;
  }
}

export const isValidUpi = (v: string) => /^[\w.-]{2,}@[A-Za-z][\w.-]{1,}$/.test(v.trim());
