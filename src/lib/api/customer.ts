import { api } from './client';
import type { NearbyShop, OrderRow, OrderStatus, ProductRow, PublicShop, Rating, Review } from './types';

export type NearbyParams = { lat: number; lng: number; radius: number; q?: string; cats?: string[] };

export function fetchNearby({ lat, lng, radius, q, cats }: NearbyParams) {
  const qs = new URLSearchParams({ lat: lat.toFixed(6), lng: lng.toFixed(6), radius: String(radius) });
  if (q) qs.set('q', q);
  if (cats?.length) qs.set('cats', cats.join(','));
  return api<NearbyShop[]>(`/shops/nearby?${qs}`, { auth: false });
}

export const fetchShop = (id: string) => api<PublicShop>(`/shops/${id}`, { auth: false });
export const fetchShopProducts = (id: string) => api<ProductRow[]>(`/shops/${id}/products`, { auth: false });

export type NewOrder = { shop_id: string; items: { product_id: string; base_qty: number }[]; note?: string };
export const placeOrder = (o: NewOrder) => api<OrderRow>('/customer/orders', { method: 'POST', body: o, auth: 'customer' });
export const fetchMyOrders = () => api<OrderRow[]>('/customer/orders', { auth: 'customer' });
export const cancelOrder = (id: string) => api<OrderRow>(`/customer/orders/${id}/cancel`, { method: 'POST', auth: 'customer' });

// Owner side
export const fetchShopOrders = () => api<OrderRow[]>('/me/orders');
export const setOrderStatus = (id: string, status: Exclude<OrderStatus, 'pending' | 'cancelled'>) =>
  api<OrderRow>(`/me/orders/${id}`, { method: 'PATCH', body: { status } });

export const fetchShopReviews = (id: string) => api<Review[]>(`/shops/${id}/reviews`, { auth: false });
export const rateShop = (orderId: string, r: Rating) => api<Rating>(`/customer/orders/${orderId}/rating`, { method: 'POST', body: r, auth: 'customer' });
export const rateCustomer = (orderId: string, r: Rating) => api<Rating>(`/me/orders/${orderId}/rating`, { method: 'POST', body: r });
export const fetchMyRating = () => api<{ avg: number; count: number }>('/me/rating');
