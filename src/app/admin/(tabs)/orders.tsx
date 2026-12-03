import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { AdminPage, AdminSearch, ListRow, Loading, Panel, Pill, STATUS_TONE } from '@/components/admin/AdminUI';
import { FilterChip, type } from '@/components/kit';
import { dateLabel } from '@/components/OrderTimeline';
import { adminApi, useAdmin } from '@/lib/api/hooks';
import type { OrderStatus } from '@/lib/api/types';
import { formatBaseQty, localName, money } from '@/lib/format';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

const STATUSES: (OrderStatus | 'all')[] = ['all', 'pending', 'accepted', 'ready', 'completed', 'rejected', 'cancelled'];

export default function AdminOrders() {
  const { t } = useApp();
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [status, setStatus] = useState<OrderStatus | 'all'>('all');
  useEffect(() => {
    const id = setTimeout(() => setDq(q), 300);
    return () => clearTimeout(id);
  }, [q]);
  const list = useAdmin(['orders', dq, status], () => adminApi.orders(dq || undefined, status === 'all' ? undefined : status));

  return (
    <AdminPage title="Orders" subtitle={list.data ? `${list.data.length} orders` : undefined} refreshing={list.isRefetching} onRefresh={() => list.refetch()}>
      <AdminSearch value={q} onChange={setQ} placeholder="Search by code, customer, shop, mobile" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {STATUSES.map((s) => (
          <FilterChip key={s} label={s} active={status === s} onPress={() => setStatus(s)} />
        ))}
      </ScrollView>
      <Panel>
        {list.isPending ? (
          <Loading />
        ) : (
          (list.data ?? []).map((o, i, arr) => (
            <ListRow key={o.id} last={i === arr.length - 1}>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={{ fontWeight: '800', color: colors.ink }}>#{o.code}</Text>
                  <Pill text={o.status} tone={STATUS_TONE[o.status]} />
                  <Text style={type.small}>{dateLabel(o.created_at)}</Text>
                </View>
                <Text style={{ fontWeight: '600', color: colors.inkSoft }} numberOfLines={1}>
                  {o.shop_name} → {o.customer_name} (+91 {o.customer_mobile})
                </Text>
                <Text style={type.small} numberOfLines={2}>
                  {o.items.map((it) => `${localName(it.names, 'en', it.catalog_key ?? undefined, it.primary_lang)} ${formatBaseQty(it.base_qty, it.unit, t)}`).join(' · ')}
                </Text>
              </View>
              <Text style={{ fontWeight: '800', color: colors.ink, minWidth: 70, textAlign: 'right' }}>{money(o.total)}</Text>
            </ListRow>
          ))
        )}
        {list.data?.length === 0 && <Text style={type.small}>No orders found</Text>}
      </Panel>
    </AdminPage>
  );
}
