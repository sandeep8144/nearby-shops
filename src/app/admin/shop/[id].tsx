import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { AdminPage, ListRow, Loading, Panel, Pill, StatCard, STATUS_TONE } from '@/components/admin/AdminUI';
import { Btn, Thumb, type } from '@/components/kit';
import { dateLabel } from '@/components/OrderTimeline';
import { Stars } from '@/components/Rating';
import { adminApi, useAdmin, useAdminAction } from '@/lib/api/hooks';
import { useAuth } from '@/lib/auth';
import { localName, money, packLabel } from '@/lib/format';
import { callNumber, openDirections } from '@/lib/links';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

export default function AdminShopDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useApp();
  const q = useAdmin(['shop', id], () => adminApi.shop(id));
  const act = useAdminAction();
  const canEdit = useAuth().admin?.role !== 'viewer';
  const d = q.data;

  return (
    <AdminPage
      title={d?.shop.name ?? 'Shop'}
      subtitle={d ? `${d.shop.owner_name} · ${d.shop.owner_email}` : undefined}
      back
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    >
      {!d ? (
        <Loading />
      ) : (
        <>
          <Panel>
            <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
              <Thumb uri={d.shop.photo_url} category={d.shop.category} size={72} radius={18} />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Pill text={d.shop.is_open ? 'Open' : 'Closed'} tone={d.shop.is_open ? 'good' : 'neutral'} />
                  <Pill text={d.shop.category} />
                  {d.shop.is_blocked && <Pill text="Blocked" tone="bad" />}
                  {d.shop.payout_change_waiting && <Pill text="Payout change waiting" tone="bad" />}
                </View>
                <Text style={type.small}>+91 {d.shop.mobile}</Text>
                <Text style={type.small} numberOfLines={2}>
                  {d.shop.address}
                </Text>
                <Text style={type.small}>Registered {dateLabel(d.shop.created_at)}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Btn title="Call" icon="call-outline" variant="outline" size="sm" onPress={() => callNumber(d.shop.mobile)} />
              <Btn title="Map" icon="navigate-outline" variant="outline" size="sm" onPress={() => openDirections(d.shop, d.shop.name)} />
              {canEdit && (<Btn
                title={d.shop.is_blocked ? 'Unblock shop' : 'Block shop'}
                icon={d.shop.is_blocked ? 'lock-open-outline' : 'ban-outline'}
                variant={d.shop.is_blocked ? 'secondary' : 'danger'}
                size="sm"
                loading={act.isPending}
                onPress={() => act.mutate(() => adminApi.blockOwner(d.shop.owner_id, !d.shop.is_blocked))}
              />)}
              {canEdit && d.shop.payout_pin_set && (
                <Btn
                  title="Reset payout PIN"
                  icon="key-outline"
                  variant="outline"
                  size="sm"
                  loading={act.isPending}
                  onPress={() => act.mutate(() => adminApi.resetPayoutPin(d.shop.id))}
                />
              )}
              {canEdit && d.shop.has_login_pin && (
                <Btn
                  title="Reset login PIN"
                  icon="keypad-outline"
                  variant="outline"
                  size="sm"
                  loading={act.isPending}
                  onPress={() => act.mutate(() => adminApi.resetOwnerLoginPin(d.shop.id))}
                />
              )}
            </View>
          </Panel>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <StatCard icon="cube-outline" label="Products" value={String(d.products.length)} />
            <StatCard icon="receipt-outline" label="Orders" value={String(d.orders.length)} tint="#EA580C" />
            <StatCard
              icon="cash-outline"
              label="Completed sales"
              value={money(d.orders.filter((o) => o.status === 'completed').reduce((s, o) => s + o.total, 0))}
              tint={colors.open}
            />
            <StatCard icon="star-outline" label="Rating" value={d.shop.rating_avg != null ? d.shop.rating_avg.toFixed(1) : '—'} sub={`${d.reviews.filter((r) => r.direction === 'customer_to_shop').length} reviews`} tint="#D97706" />
          </View>

          <Panel title={`Products (${d.products.length})`}>
            {d.products.map((p, i) => (
              <ListRow key={p.id} last={i === d.products.length - 1}>
                <Thumb uri={p.image_url} category={d.shop.category} size={42} radius={10} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={1}>
                    {localName(p.names, 'en', p.catalog_key ?? undefined, p.primary_lang)}
                  </Text>
                  <Text style={type.small}>{p.expiry ? `Expires ${p.expiry}` : 'No expiry'}</Text>
                </View>
                {!p.in_stock && <Pill text="Out of stock" />}
                <Text style={{ fontWeight: '800', color: colors.ink }}>
                  {money(p.price)}/{packLabel(p.unit_qty, p.unit, t)}
                </Text>
              </ListRow>
            ))}
            {d.products.length === 0 && <Text style={type.small}>No products</Text>}
          </Panel>

          <Panel title="Recent orders">
            {d.orders.map((o, i) => (
              <ListRow key={o.id} last={i === d.orders.length - 1}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }}>
                    #{o.code} · {o.customer_name}
                  </Text>
                  <Text style={type.small}>{dateLabel(o.created_at)}</Text>
                </View>
                <Pill text={o.status} tone={STATUS_TONE[o.status]} />
                <Text style={{ fontWeight: '800', color: colors.ink, minWidth: 64, textAlign: 'right' }}>{money(o.total)}</Text>
              </ListRow>
            ))}
            {d.orders.length === 0 && <Text style={type.small}>No orders</Text>}
          </Panel>

          <Panel title="Ratings (both ways)">
            {d.reviews.map((r, i) => (
              <ListRow key={r.id} last={i === d.reviews.length - 1}>
                <Ionicons name={r.direction === 'customer_to_shop' ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'} size={20} color={colors.muted} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }}>
                    {r.direction === 'customer_to_shop' ? `From ${r.customer_name}` : `To ${r.customer_name}`}
                  </Text>
                  {r.comment ? <Text style={type.small}>“{r.comment}”</Text> : null}
                </View>
                <Stars value={r.stars} size={13} showValue={false} />
              </ListRow>
            ))}
            {d.reviews.length === 0 && <Text style={type.small}>No ratings</Text>}
          </Panel>

          <Panel title="Owner devices">
            {d.devices.map((dv, i) => (
              <ListRow key={dv.id} last={i === d.devices.length - 1}>
                <Ionicons name="phone-portrait-outline" size={20} color={colors.muted} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }}>{dv.device_name ?? 'Unknown device'}</Text>
                  <Text style={type.small}>
                    {dv.os_version ?? dv.platform} · IP {dv.ip ?? '?'} · {dateLabel(dv.last_seen_at)}
                  </Text>
                </View>
                {dv.revoked_at ? <Pill text="Signed out" /> : <Pill text="Active" tone="good" />}
              </ListRow>
            ))}
          </Panel>
        </>
      )}
    </AdminPage>
  );
}
