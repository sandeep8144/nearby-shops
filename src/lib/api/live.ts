import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/lib/auth';
import { api } from './client';
import { qk } from './hooks';

type Pulse = { shops: number; products: number; shop_orders?: number; my_orders?: number };

/**
 * Background "has anything changed?" check every 2 s (a ~60-byte reply). When the server says a
 * counter moved, only that data is reloaded — silently, without spinners:
 * - customers: shop open/closed → nearby list + shop pages; my orders → order status (ready!)
 * - owners: new/changed orders for their shop
 * Products are not auto-reloaded; they refresh when a shop page opens or on Refresh.
 */
export function useLiveUpdates(role: 'customer' | 'owner', shopId?: string) {
  const qc = useQueryClient();
  const { customer, user } = useAuth();
  const prev = useRef<Pulse | null>(null);

  const { data } = useQuery({
    queryKey: ['pulse', role, shopId ?? customer?.id ?? ''],
    queryFn: () =>
      api<Pulse>(`/pulse${role === 'owner' && shopId ? `?shop=${shopId}` : ''}`, { auth: role === 'customer' ? 'customer' : false, timeoutMs: 8_000 }),
    refetchInterval: 2_000,
    staleTime: 0,
    gcTime: 10_000,
    retry: false,
    enabled: role === 'customer' ? !!customer : !!user && !!shopId,
  });

  useEffect(() => {
    if (!data) return;
    const before = prev.current;
    prev.current = data;
    if (!before) return; // first answer: just remember it
    if (data.shops !== before.shops) {
      qc.invalidateQueries({ queryKey: ['nearby'] });
      qc.invalidateQueries({ queryKey: ['public-shop'] });
    }
    if (role === 'customer' && data.my_orders !== before.my_orders) qc.invalidateQueries({ queryKey: qk.myOrders(customer?.id) });
    if (role === 'owner' && data.shop_orders !== before.shop_orders) {
      qc.invalidateQueries({ queryKey: qk.shopOrders(user?.id) });
      // Orders move stock and sales: keep the Stock tab current.
      qc.invalidateQueries({ queryKey: ['owner', 'stock'] });
      qc.invalidateQueries({ queryKey: ['owner', 'report'] });
    }
  }, [data, qc, role, customer?.id, user?.id]);
}
