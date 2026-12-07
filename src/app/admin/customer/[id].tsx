import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { AdminPage, ListRow, Loading, Panel, Pill, StatCard, STATUS_TONE } from '@/components/admin/AdminUI';
import { Btn, type } from '@/components/kit';
import { dateLabel } from '@/components/OrderTimeline';
import { Stars } from '@/components/Rating';
import { adminApi, useAdmin, useAdminAction } from '@/lib/api/hooks';
import { useAuth } from '@/lib/auth';
import { money } from '@/lib/format';
import { callNumber } from '@/lib/links';
import { colors } from '@/lib/theme';

export default function AdminCustomerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useAdmin(['customer', id], () => adminApi.customer(id));
  const act = useAdminAction();
  const canEdit = useAuth().admin?.role !== 'viewer';
  const d = q.data;
  const given = d?.reviews.filter((r) => r.direction === 'customer_to_shop') ?? [];
  const received = d?.reviews.filter((r) => r.direction === 'shop_to_customer') ?? [];
  const avgReceived = received.length ? received.reduce((s, r) => s + r.stars, 0) / received.length : null;

  return (
    <AdminPage
      title={d?.customer.name ?? 'Customer'}
      subtitle={d ? `+91 ${d.customer.mobile}${d.customer.email ? ` · ${d.customer.email}` : ''}` : undefined}
      back
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    >
      {!d ? (
        <Loading />
      ) : (
        <>
          <Panel>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {d.customer.is_blocked ? <Pill text="Blocked" tone="bad" /> : <Pill text="Active" tone="good" />}
              <Text style={type.small}>Joined {dateLabel(d.customer.created_at)}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Btn title="Call" icon="call-outline" variant="outline" size="sm" onPress={() => callNumber(d.customer.mobile)} />
              {canEdit && (<Btn
                title={d.customer.is_blocked ? 'Unblock customer' : 'Block customer'}
                icon={d.customer.is_blocked ? 'lock-open-outline' : 'ban-outline'}
                variant={d.customer.is_blocked ? 'secondary' : 'danger'}
                size="sm"
                loading={act.isPending}
                onPress={() => act.mutate(() => adminApi.blockCustomer(d.customer.id, !d.customer.is_blocked))}
              />)}
              {canEdit && d.customer.has_login_pin && (
                <Btn
                  title="Reset login PIN"
                  icon="keypad-outline"
                  variant="outline"
                  size="sm"
                  loading={act.isPending}
                  onPress={() => act.mutate(() => adminApi.resetCustomerLoginPin(d.customer.id))}
                />
              )}
            </View>
          </Panel>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <StatCard icon="receipt-outline" label="Orders" value={String(d.orders.length)} tint="#EA580C" />
            <StatCard icon="cash-outline" label="Spent (picked up)" value={money(d.orders.filter((o) => o.status === 'completed').reduce((s, o) => s + o.total, 0))} tint={colors.open} />
            <StatCard icon="star-outline" label="Rating from shops" value={avgReceived != null ? avgReceived.toFixed(1) : '—'} sub={`${received.length} ratings`} tint="#D97706" />
            <StatCard icon="chatbubbles-outline" label="Reviews written" value={String(given.length)} tint="#2563EB" />
          </View>

          <Panel title="Orders">
            {d.orders.map((o, i) => (
              <ListRow key={o.id} last={i === d.orders.length - 1}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }}>
                    #{o.code} · {o.shop_name}
                  </Text>
                  <Text style={type.small}>
                    {dateLabel(o.created_at)} · {o.items.length} items
                  </Text>
                </View>
                <Pill text={o.status} tone={STATUS_TONE[o.status]} />
                <Text style={{ fontWeight: '800', color: colors.ink, minWidth: 64, textAlign: 'right' }}>{money(o.total)}</Text>
              </ListRow>
            ))}
            {d.orders.length === 0 && <Text style={type.small}>No orders</Text>}
          </Panel>

          <Panel title="Ratings">
            {d.reviews.map((r, i) => (
              <ListRow key={r.id} last={i === d.reviews.length - 1}>
                <Ionicons name={r.direction === 'customer_to_shop' ? 'arrow-up-circle-outline' : 'arrow-down-circle-outline'} size={20} color={colors.muted} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }}>{r.direction === 'customer_to_shop' ? `Rated ${r.shop_name}` : `Rated by ${r.shop_name}`}</Text>
                  {r.comment ? <Text style={type.small}>“{r.comment}”</Text> : null}
                </View>
                <Stars value={r.stars} size={13} showValue={false} />
              </ListRow>
            ))}
            {d.reviews.length === 0 && <Text style={type.small}>No ratings</Text>}
          </Panel>

          <Panel title="Devices">
            {d.devices.map((dv, i) => (
              <ListRow key={dv.id} last={i === d.devices.length - 1}>
                <Ionicons name={dv.platform === 'web' ? 'desktop-outline' : 'phone-portrait-outline'} size={20} color={colors.muted} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }}>{dv.device_name ?? 'Unknown device'}</Text>
                  <Text style={type.small}>
                    {dv.os_version ?? dv.platform} · IP {dv.ip ?? '?'} · {dateLabel(dv.last_seen_at)}
                  </Text>
                </View>
                {dv.revoked_at ? <Pill text="Signed out" /> : <Pill text="Active" tone="good" />}
              </ListRow>
            ))}
            {d.devices.length === 0 && <Text style={type.small}>No devices</Text>}
          </Panel>
        </>
      )}
    </AdminPage>
  );
}
