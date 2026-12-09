import { api } from './client';
import type { NearbyShop, OrderRow, OrderStatus, ProductRow, PublicShop, Rating, Review, TrackInfo, PayInfo } from './types';

export type NearbyParams = { lat: number; lng: number; radius: number; q?: string; cats?: string[] };

export function fetchNearby({ lat, lng, radius, q, cats }: NearbyParams) {
  const qs = new URLSearchParams({ lat: lat.toFixed(6), lng: lng.toFixed(6), radius: String(radius) });
  if (q) qs.set('q', q);
  if (cats?.length) qs.set('cats', cats.join(','));
  return api<NearbyShop[]>(`/shops/nearby?${qs}`, { auth: false });
}

export const fetchShop = (id: string) => api<PublicShop>(`/shops/${id}`, { auth: false });
export const fetchShopProducts = (id: string) => api<ProductRow[]>(`/shops/${id}/products`, { auth: false });

export type NewOrder = {
  shop_id: string;
  items: { product_id: string; base_qty: number }[];
  note?: string;
  fulfilment?: 'pickup' | 'delivery';
  payment?: 'cash' | 'online';
  delivery?: { address: string; latitude: number; longitude: number };
  share_location?: boolean;
  /** Pickup: when the customer will come (ISO). */
  pickup_at?: string;
  /** Urgent option picked (its minutes). */
  express_minutes?: number;
};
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

// Online payment and live tracking
export const payOrder = (id: string, method: 'upi' | 'card', ref?: string) =>
  api<OrderRow>(`/customer/orders/${id}/pay`, { method: 'POST', body: { method, ref }, auth: 'customer' });
export const fetchPayInfo = (id: string) => api<PayInfo>(`/customer/orders/${id}/pay-info`, { auth: 'customer' });
export const markPaymentReceived = (id: string) => api<OrderRow>(`/me/orders/${id}/payment-received`, { method: 'POST' });
export const setSharing = (id: string, sharing: boolean) =>
  api<OrderRow>(`/customer/orders/${id}/share`, { method: 'POST', body: { sharing }, auth: 'customer' });
export const sendLocation = (role: 'customer' | 'owner', id: string, p: { latitude: number; longitude: number; accuracy?: number }) =>
  role === 'customer'
    ? api<void>(`/customer/orders/${id}/location`, { method: 'POST', body: p, auth: 'customer' })
    : api<void>(`/me/orders/${id}/location`, { method: 'POST', body: p });
export const fetchTrack = (role: 'customer' | 'owner', id: string) =>
  role === 'customer' ? api<TrackInfo>(`/customer/orders/${id}/track`, { auth: 'customer' }) : api<TrackInfo>(`/me/orders/${id}/track`);

export const customerBillLink = (orderId: string) => api<{ url: string }>(`/customer/orders/${orderId}/bill-link`, { method: 'POST', auth: 'customer' });
