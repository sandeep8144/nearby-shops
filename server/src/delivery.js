/** Straight-line distance in metres between two points. */
export function distanceM(a, b) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Delivery fee: per-km rate × distance (rounded up to the rupee), never below the minimum.
 * The app uses the same formula (src/lib/delivery.ts) so the price shown matches the price charged.
 */
export function deliveryFee(shop, meters) {
  const km = meters / 1000;
  const fee = Math.max(Number(shop.delivery_min_fee), Math.ceil(km * Number(shop.delivery_per_km)));
  return { km: Math.round(km * 100) / 100, fee };
}
