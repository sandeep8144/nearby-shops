import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Text, View } from 'react-native';

import { AdminPage, BarChart, ListRow, Loading, Panel, Pill, StatCard, STATUS_TONE } from '@/components/admin/AdminUI';
import { CategoryBadge, type } from '@/components/kit';
import { dateLabel } from '@/components/OrderTimeline';
import { adminApi, useAdmin } from '@/lib/api/hooks';
import { money } from '@/lib/format';
import { colors } from '@/lib/theme';

export default function AdminOverview() {
  const router = useRouter();
  const q = useAdmin(['overview'], adminApi.overview);
  const d = q.data;
  const c = d?.counts;
  const short = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return (
    <AdminPage title="Overview" subtitle="Live view of the whole platform · refreshes every 30 s" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <StatusBar style="dark" />
      {!d || !c ? (
        <Loading />
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <StatCard index={0} icon="storefront-outline" label="Shops" value={String(c.shops)} sub={`${c.open_shops} open now`} />
            <StatCard index={1} icon="people-outline" label="Customers" value={String(c.customers)} tint="#2563EB" />
            <StatCard index={2} icon="cube-outline" label="Products" value={String(c.products)} tint="#7C3AED" />
            <StatCard index={3} icon="receipt-outline" label="Orders" value={String(c.orders)} sub={`${c.orders_today} today · ${c.orders_active} active`} tint="#EA580C" />
            <StatCard index={4} icon="cash-outline" label="Completed sales" value={money(c.revenue)} sub={`${money(c.revenue_today)} today`} tint={colors.open} />
            <StatCard index={5} icon="star-outline" label="Avg shop rating" value={c.avg_shop_rating ? c.avg_shop_rating.toFixed(2) : '—'} sub={`${c.ratings} ratings`} tint="#D97706" />
            <StatCard index={6} icon="phone-portrait-outline" label="Active devices (24 h)" value={String(c.active_devices)} tint="#0891B2" />
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
            <Panel title="Orders per day · last 14 days" style={{ flexGrow: 2, flexBasis: 420 }}>
              <BarChart data={d.daily.map((x) => ({ label: short(x.day), value: x.orders }))} />
            </Panel>
            <Panel title="Top shops" style={{ flexGrow: 1, flexBasis: 300 }}>
              {d.top_shops.map((s, i) => (
                <ListRow key={s.id} last={i === d.top_shops.length - 1} onPress={() => router.push({ pathname: '/admin/shop/[id]', params: { id: s.id } })}>
                  <CategoryBadge category={s.category} size={34} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={1}>
                      {s.name}
                    </Text>
                    <Text style={type.small}>{s.orders} orders</Text>
                  </View>
                  <Text style={{ fontWeight: '800', color: colors.ink }}>{money(s.revenue)}</Text>
                </ListRow>
              ))}
              {d.top_shops.length === 0 && <Text style={type.small}>No shops yet</Text>}
            </Panel>
          </View>

          <Panel title="Latest orders" right={<Text onPress={() => router.navigate('/admin/orders')} style={{ color: colors.brand, fontWeight: '700' }}>See all</Text>}>
            {d.recent.map((o, i) => (
              <ListRow key={o.id} last={i === d.recent.length - 1}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={1}>
                    #{o.code} · {o.shop_name}
                  </Text>
                  <Text style={type.small}>
                    {o.customer_name} · {dateLabel(o.created_at)}
                  </Text>
                </View>
                <Pill text={o.status} tone={STATUS_TONE[o.status]} />
                <Text style={{ fontWeight: '800', color: colors.ink, minWidth: 70, textAlign: 'right' }}>{money(o.total)}</Text>
              </ListRow>
            ))}
            {d.recent.length === 0 && <Text style={type.small}>No orders yet</Text>}
          </Panel>
        </>
      )}
    </AdminPage>
  );
}
