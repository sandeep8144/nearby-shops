/**
 * Change counters for near-instant updates. Apps ask GET /api/pulse every ~2 s (a ~60-byte reply,
 * no database work) and reload data only when a counter moved:
 *   shops    – any shop opened/closed or edited
 *   products – any product added/changed/removed
 *   orders   – per shop and per customer, on every order change (placed, accepted, ready, …)
 * Counters live in memory; after a server restart they start from a new random base, so apps
 * simply see "changed" once and reload.
 */
const base = Date.now() % 1_000_000;
let shops = base;
let products = base;
const shopOrders = new Map();
const customerOrders = new Map();

export const bumpShops = () => void shops++;
export const bumpProducts = () => void products++;
export function bumpOrders(shopId, customerId) {
  if (shopId) shopOrders.set(shopId, (shopOrders.get(shopId) ?? base) + 1);
  if (customerId) customerOrders.set(customerId, (customerOrders.get(customerId) ?? base) + 1);
}

export function pulse({ shopId, customerId }) {
  return {
    shops,
    products,
    ...(shopId ? { shop_orders: shopOrders.get(shopId) ?? base } : {}),
    ...(customerId ? { my_orders: customerOrders.get(customerId) ?? base } : {}),
  };
}
