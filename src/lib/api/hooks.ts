import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth';
import {
  cancelOrder,
  fetchMyOrders,
  fetchPayInfo,
  fetchTrack,
  markPaymentReceived,
  payOrder,
  setSharing,
  fetchNearby,
  fetchShop,
  fetchShopOrders,
  fetchMyRating,
  fetchShopProducts,
  fetchShopReviews,
  placeOrder,
  rateCustomer,
  rateShop,
  setOrderStatus,
  type NearbyParams,
  type NewOrder,
} from './customer';
import {
  adjustStock,
  cancelPayoutChange,
  deleteProduct,
  fetchCatalog,
  fetchMyShop,
  fetchReport,
  fetchStock,
  fetchStockMoves,
  listProducts,
  recordPurchase,
  saveProduct,
  setLowStockAt,
  setProductStock,
  stopCountingStock,
  updateShop,
} from './owner';
import { adminApi } from './admin';
import type { AdjustInput, OrderRow, OrderStatus, ProductInput, ProductRow, PurchaseInput, Rating, ShopPatch, ShopRow } from './types';

/** Query keys start with the role so signing out clears exactly that person's data. */
export const qk = {
  shop: (uid?: string) => ['owner', 'shop', uid] as const,
  products: (shopId?: string) => ['owner', 'products', shopId] as const,
  shopOrders: (uid?: string) => ['owner', 'orders', uid] as const,
  myOrders: (cid?: string) => ['customer', 'orders', cid] as const,
  catalog: ['catalog'] as const,
  nearby: (p: NearbyParams) => ['nearby', p.lat.toFixed(4), p.lng.toFixed(4), p.radius, p.q ?? '', (p.cats ?? []).join(',')] as const,
  publicShop: (id: string) => ['public-shop', id] as const,
  publicProducts: (id: string) => ['public-products', id] as const,
  reviews: (id: string) => ['public-reviews', id] as const,
  myRating: (uid?: string) => ['owner', 'rating', uid] as const,
  stock: (uid?: string) => ['owner', 'stock', uid] as const,
  stockMoves: (uid?: string, productId?: string) => ['owner', 'stock-moves', uid, productId ?? 'all'] as const,
  report: (uid?: string, from?: string, to?: string) => ['owner', 'report', uid, from, to] as const,
};

/**
 * Live changes arrive through the 2-second background check in live.ts, which reloads data only
 * when something changed. This slower poll is just a safety net.
 */
const LIVE = 60_000;

// ------------------------------------------------------------------ owner

export function useMyShop() {
  const { user } = useAuth();
  return useQuery({ queryKey: qk.shop(user?.id), queryFn: fetchMyShop, enabled: !!user });
}

export function useUpdateShop() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: ({ patch }: { id: string; patch: ShopPatch }) => updateShop(patch),
    // Optimistic: the open/closed switch must react instantly.
    onMutate: async ({ patch }) => {
      const key = qk.shop(user?.id);
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<ShopRow | null>(key);
      if (prev) qc.setQueryData<ShopRow>(key, { ...prev, ...patch });
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.shop(user?.id), ctx.prev);
    },
    onSuccess: (shop) => {
      qc.setQueryData(qk.shop(user?.id), shop);
      qc.invalidateQueries({ queryKey: ['nearby'] });
      qc.invalidateQueries({ queryKey: qk.publicShop(shop.id) });
    },
  });
}

/** Owner cancels a waiting change to where customers pay. */
export function useCancelPayoutChange() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: cancelPayoutChange,
    onSuccess: (shop) => qc.setQueryData(qk.shop(user?.id), shop),
  });
}

export function useProducts(shopId?: string) {
  return useQuery({ queryKey: qk.products(shopId), queryFn: listProducts, enabled: !!shopId });
}

export function useSaveProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProductInput) => saveProduct(input),
    onSuccess: (row, input) => {
      qc.setQueryData<ProductRow[]>(qk.products(input.shop_id), (list = []) => {
        const exists = list.some((p) => p.id === row.id);
        return exists ? list.map((p) => (p.id === row.id ? row : p)) : [row, ...list];
      });
      qc.invalidateQueries({ queryKey: qk.publicProducts(input.shop_id) });
    },
  });
}

export function useToggleStock(shopId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, inStock }: { id: string; inStock: boolean }) => setProductStock(id, inStock),
    onMutate: async ({ id, inStock }) => {
      const key = qk.products(shopId);
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<ProductRow[]>(key);
      qc.setQueryData<ProductRow[]>(key, (list = []) => list.map((p) => (p.id === id ? { ...p, in_stock: inStock } : p)));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.products(shopId), ctx.prev);
    },
  });
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: ProductRow) => deleteProduct(p.id),
    onSuccess: (_d, p) => {
      qc.setQueryData<ProductRow[]>(qk.products(p.shop_id), (list = []) => list.filter((x) => x.id !== p.id));
    },
  });
}

export function useShopOrders() {
  const { user } = useAuth();
  return useQuery({ queryKey: qk.shopOrders(user?.id), queryFn: fetchShopOrders, enabled: !!user, refetchInterval: LIVE });
}

export function useSetOrderStatus() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: Exclude<OrderStatus, 'pending' | 'cancelled'> }) => setOrderStatus(id, status),
    onMutate: async ({ id, status }) => {
      const key = qk.shopOrders(user?.id);
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<OrderRow[]>(key);
      qc.setQueryData<OrderRow[]>(key, (list = []) => list.map((o) => (o.id === id ? { ...o, status } : o)));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.shopOrders(user?.id), ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.shopOrders(user?.id) }),
  });
}

// ------------------------------------------------------------------ shared / customer

export function useCatalog() {
  return useQuery({ queryKey: qk.catalog, queryFn: fetchCatalog, staleTime: 60 * 60 * 1000 });
}

export function useNearby(params: NearbyParams | null) {
  return useQuery({
    queryKey: params ? qk.nearby(params) : ['nearby', 'none'],
    queryFn: () => fetchNearby(params!),
    enabled: !!params,
    placeholderData: keepPreviousData, // keep showing results while typing
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: LIVE,
  });
}

export function usePublicShop(id: string) {
  return useQuery({ queryKey: qk.publicShop(id), queryFn: () => fetchShop(id), staleTime: 0, refetchOnMount: 'always', refetchInterval: LIVE });
}

export function usePublicProducts(id: string) {
  // Products reload when the shop page opens or on Refresh (not in the background).
  return useQuery({ queryKey: qk.publicProducts(id), queryFn: () => fetchShopProducts(id), staleTime: 0, refetchOnMount: 'always' });
}

export function useMyOrders() {
  const { customer } = useAuth();
  return useQuery({ queryKey: qk.myOrders(customer?.id), queryFn: fetchMyOrders, enabled: !!customer, refetchInterval: LIVE });
}

export function usePlaceOrder() {
  const qc = useQueryClient();
  const { customer } = useAuth();
  return useMutation({
    mutationFn: (o: NewOrder) => placeOrder(o),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.myOrders(customer?.id) }),
  });
}

export function useCancelOrder() {
  const qc = useQueryClient();
  const { customer } = useAuth();
  return useMutation({
    mutationFn: (id: string) => cancelOrder(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.myOrders(customer?.id) }),
  });
}

// ------------------------------------------------------------------ ratings

export function useShopReviews(id: string) {
  return useQuery({ queryKey: qk.reviews(id), queryFn: () => fetchShopReviews(id) });
}

export function useMyShopRating() {
  const { user } = useAuth();
  return useQuery({ queryKey: qk.myRating(user?.id), queryFn: fetchMyRating, enabled: !!user });
}

/** Customer rates a shop after pickup. */
export function useRateShop() {
  const qc = useQueryClient();
  const { customer } = useAuth();
  return useMutation({
    mutationFn: ({ orderId, rating }: { orderId: string; rating: Rating }) => rateShop(orderId, rating),
    onSuccess: (rating, { orderId }) => {
      qc.setQueryData<OrderRow[]>(qk.myOrders(customer?.id), (list = []) => list.map((o) => (o.id === orderId ? { ...o, my_rating: rating } : o)));
      qc.invalidateQueries({ queryKey: ['nearby'] });
    },
  });
}

/** Shop rates a customer after pickup. */
export function useRateCustomer() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: ({ orderId, rating }: { orderId: string; rating: Rating }) => rateCustomer(orderId, rating),
    onSuccess: (rating, { orderId }) => {
      qc.setQueryData<OrderRow[]>(qk.shopOrders(user?.id), (list = []) => list.map((o) => (o.id === orderId ? { ...o, my_rating: rating } : o)));
    },
  });
}

// ------------------------------------------------------------------ admin

export function useAdmin<T>(key: (string | undefined)[], fn: () => Promise<T>) {
  const { admin } = useAuth();
  return useQuery({ queryKey: ['admin', ...key], queryFn: fn, enabled: !!admin, refetchInterval: 30_000 });
}

export function useAdminAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSettled: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });
}

export { adminApi };

// ------------------------------------------------------------------ payment and live tracking

export function usePayOrder() {
  const qc = useQueryClient();
  const { customer } = useAuth();
  return useMutation({
    mutationFn: ({ id, method, ref }: { id: string; method: 'upi' | 'card'; ref?: string }) => payOrder(id, method, ref),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.myOrders(customer?.id) }),
  });
}

export function usePaymentReceived() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: (id: string) => markPaymentReceived(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.shopOrders(user?.id) }),
  });
}

/** The shop's UPI / bank details for paying one order. */
export function usePayInfo(id: string, enabled: boolean) {
  return useQuery({ queryKey: ['pay-info', id], queryFn: () => fetchPayInfo(id), enabled, staleTime: 0 });
}

export function useSetSharing() {
  const qc = useQueryClient();
  const { customer } = useAuth();
  return useMutation({
    mutationFn: ({ id, sharing }: { id: string; sharing: boolean }) => setSharing(id, sharing),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.myOrders(customer?.id) }),
  });
}

/** Live map data for one order, refreshed every 4 seconds while the screen is open. */
export function useTrack(role: 'customer' | 'owner', id: string) {
  return useQuery({ queryKey: ['track', role, id], queryFn: () => fetchTrack(role, id), refetchInterval: 4000 });
}

// ------------------------------------------------------------------ stock & profit

export function useStock() {
  const { user } = useAuth();
  return useQuery({ queryKey: qk.stock(user?.id), queryFn: fetchStock, enabled: !!user });
}

export function useStockMoves(productId?: string) {
  const { user } = useAuth();
  return useQuery({ queryKey: qk.stockMoves(user?.id, productId), queryFn: () => fetchStockMoves(productId), enabled: !!user });
}

export function useReport(from: string, to: string) {
  const { user } = useAuth();
  return useQuery({ queryKey: qk.report(user?.id, from, to), queryFn: () => fetchReport(from, to), enabled: !!user, placeholderData: keepPreviousData });
}

/** After any stock change: stock list, moves, reports and the products tab all reload. */
function useStockChanged() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['owner', 'stock'] });
    qc.invalidateQueries({ queryKey: ['owner', 'stock-moves'] });
    qc.invalidateQueries({ queryKey: ['owner', 'report'] });
    qc.invalidateQueries({ queryKey: ['owner', 'products'] });
    qc.invalidateQueries({ queryKey: ['public-products'] });
  };
}

export function useRecordPurchase() {
  const changed = useStockChanged();
  return useMutation({ mutationFn: (b: PurchaseInput) => recordPurchase(b), onSuccess: changed });
}

export function useAdjustStock() {
  const changed = useStockChanged();
  return useMutation({ mutationFn: (b: AdjustInput) => adjustStock(b), onSuccess: changed });
}

export function useStopCounting() {
  const changed = useStockChanged();
  return useMutation({ mutationFn: (id: string) => stopCountingStock(id), onSuccess: changed });
}

export function useSetLowStock() {
  const changed = useStockChanged();
  return useMutation({ mutationFn: ({ id, at }: { id: string; at: number | null }) => setLowStockAt(id, at), onSuccess: changed });
}
