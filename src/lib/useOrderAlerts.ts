import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useToast } from '@/components/Toast';
import { haptic } from '@/components/ui';
import type { OrderRow } from './api/types';
import { money } from './format';
import { notify, setupNotifications } from './notify';
import { useApp } from './store';

/**
 * Watches the order list (refreshed every 15 s) and alerts on changes:
 * customers when the shop accepts / marks ready / declines; owners when a new order arrives.
 * The first load only records the current state, so nothing old is announced.
 */
export function useOrderAlerts(role: 'customer' | 'owner', orders: OrderRow[] | undefined) {
  const { t } = useApp();
  const toast = useToast();
  const router = useRouter();
  const seen = useRef<Map<string, OrderRow['status']> | null>(null);

  useEffect(() => {
    setupNotifications();
  }, []);

  useEffect(() => {
    if (!orders) return;
    const prev = seen.current;
    const next = new Map(orders.map((o) => [o.id, o.status]));
    seen.current = next;
    if (!prev) return;

    for (const o of orders) {
      const before = prev.get(o.id);
      if (role === 'owner' && !before && o.status === 'pending') {
        const paid = o.payment_status === 'paid' ? ` · ✅ ${t(o.payment_method === 'card' ? 'pay_card' : 'pay_upi')}` : o.payment_status === 'claimed' ? ` · ${t('pay_claimed')}` : '';
        const how = o.fulfilment === 'delivery' ? ` · 🛵 ${t('homeDelivery')}` : '';
        const body = `${o.customer_name} · ${money(o.total)} · ${t('items', { n: o.items.length })}${how}${paid}`;
        haptic('success');
        notify(t('newOrderTitle'), body);
        toast.show({ title: t('newOrderTitle'), body, tone: 'success', icon: 'receipt', onPress: () => router.navigate('/owner/orders') });
      }
      if (role === 'customer' && before && before !== o.status) {
        const shop = o.shop_name ?? '';
        if (o.status === 'ready') {
          haptic('success');
          notify(t('orderReadyTitle'), t('orderReadyBody', { shop, code: o.code }));
          toast.show({ title: t('orderReadyTitle'), body: t('orderReadyBody', { shop, code: o.code }), tone: 'success', icon: 'bag-check', onPress: () => router.navigate('/customer/orders') });
        } else if (o.status === 'accepted') {
          notify(t('orderAcceptedTitle'), t('orderAcceptedBody', { shop }));
          toast.show({ title: t('orderAcceptedTitle'), body: t('orderAcceptedBody', { shop }), icon: 'checkmark-circle', onPress: () => router.navigate('/customer/orders') });
        } else if (o.status === 'rejected') {
          haptic('warning');
          notify(t('orderDeclinedTitle'), shop);
          toast.show({ title: t('orderDeclinedTitle'), body: shop, tone: 'warn' });
        }
      }
    }
  }, [orders, role, t, toast, router]);
}
