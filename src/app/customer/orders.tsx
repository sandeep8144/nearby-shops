import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Banner, Btn, Empty, Tap, Thumb, type } from '@/components/kit';
import { isActive, OrderCard } from '@/components/OrderCard';
import { OrdersHeader } from '@/components/OrdersHeader';
import { RatingSheet, Stars } from '@/components/Rating';
import { haptic } from '@/components/ui';
import { useCancelOrder, useMyOrders, useRateShop, useSetSharing } from '@/lib/api/hooks';
import type { OrderRow } from '@/lib/api/types';
import { money } from '@/lib/format';
import { callNumber, openDirections } from '@/lib/links';
import { useApp } from '@/lib/store';
import { Backdrop } from '@/components/Backdrop';
import { colors, themed, skinFor } from '@/lib/theme';

export default function CustomerOrders() {
  const { t } = useApp();
  const router = useRouter();
  const q = useMyOrders();
  const cancel = useCancelOrder();
  const rate = useRateShop();
  const sharing = useSetSharing();
  const [rating, setRating] = useState<OrderRow | null>(null);

  const all = useMemo(() => q.data ?? [], [q.data]);
  const active = all.filter(isActive);
  const history = all.filter((o) => !isActive(o));
  const spent = history.filter((o) => o.status === 'completed').reduce((s, o) => s + o.total, 0);
  const sections = [
    ...(active.length ? [{ key: 'active', title: t('activeOrders'), data: active }] : []),
    ...(history.length ? [{ key: 'history', title: t('orderHistory'), data: history }] : []),
  ];

  const renderOrder = (o: OrderRow, index: number) => (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 60).duration(380).springify().damping(18)}>
      <OrderCard
        order={o}
        title={o.shop_name ?? ''}
        avatar={<Thumb uri={o.shop_photo_url} category={o.shop_category} size={46} radius={14} />}
        onTitlePress={() => router.push({ pathname: '/shop/[id]', params: { id: o.shop_id } })}
        rating={
          o.status === 'completed' ? (
            o.my_rating ? (
              <Tap onPress={() => setRating(o)} style={s.rated} haptics={false}>
                <Text style={s.ratedLabel}>{t('yourRating')}</Text>
                <Stars value={o.my_rating.stars} size={16} showValue={false} />
                {o.my_rating.comment ? (
                  <Text style={[type.small, { flex: 1 }]} numberOfLines={1}>
                    “{o.my_rating.comment}”
                  </Text>
                ) : (
                  <View style={{ flex: 1 }} />
                )}
                <Ionicons name="create-outline" size={16} color={colors.faint} />
              </Tap>
            ) : (
              <Tap onPress={() => setRating(o)} style={s.rateCta}>
                <Ionicons name="star" size={18} color="#F59E0B" />
                <Text style={s.rateText}>{t('rateShop')}</Text>
                <Ionicons name="chevron-forward" size={16} color="#B45309" />
              </Tap>
            )
          ) : undefined
        }
        actions={
          isActive(o) ? (
            <>
              {o.payment_method && o.payment_method !== 'cash' && o.payment_status === 'unpaid' && (
                <Btn
                  title={`${t('payNow')} · ${money(o.total)}`}
                  icon="card"
                  size="sm"
                  style={{ flexBasis: '100%' }}
                  onPress={() => router.push({ pathname: '/pay/[orderId]', params: { orderId: o.id } })}
                />
              )}
              {o.fulfilment === 'delivery' && (o.status === 'accepted' || o.status === 'ready') && (
                <Btn
                  title={t('trackOrder')}
                  icon="locate"
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={() => router.push({ pathname: '/track/[orderId]', params: { orderId: o.id } })}
                />
              )}
              {o.fulfilment !== 'delivery' && o.shop_latitude != null && o.shop_longitude != null && (
                <Btn
                  title={t('directions')}
                  icon="navigate-outline"
                  variant="secondary"
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={() => openDirections({ latitude: o.shop_latitude!, longitude: o.shop_longitude! }, o.shop_name ?? '')}
                />
              )}
              {o.shop_mobile && <Btn title={t('call')} icon="call-outline" variant="outline" size="sm" onPress={() => callNumber(o.shop_mobile!)} />}
              {o.status === 'pending' && (
                <Btn
                  title={t('cancelOrder')}
                  variant="danger"
                  size="sm"
                  loading={cancel.isPending && cancel.variables === o.id}
                  onPress={() => {
                    haptic('warning');
                    cancel.mutate(o.id);
                  }}
                />
              )}
            </>
          ) : (
            <Btn title={t('orderAgain')} icon="storefront-outline" variant="outline" size="sm" onPress={() => router.push({ pathname: '/shop/[id]', params: { id: o.shop_id } })} />
          )
        }
        footer={
          <>
            {o.payment_method && o.payment_method !== 'cash' && o.payment_status === 'unpaid' && isActive(o) && <Banner tone="warn" icon="card-outline" text={t('awaitingPayment')} />}
            {o.status === 'ready' && o.fulfilment !== 'delivery' && <Banner tone="success" text={t('goToShop')} icon="walk-outline" />}
            {isActive(o) && o.fulfilment !== 'delivery' && !(o.payment_method !== 'cash' && o.payment_status === 'unpaid') ? (
              <Tap
                onPress={() => sharing.mutate({ id: o.id, sharing: !o.customer_sharing })}
                style={[s.share, o.customer_sharing && s.shareOn]}
              >
                <Text style={{ fontSize: 18 }}>📍</Text>
                <Text style={[s.shareText, o.customer_sharing && { color: '#15803D' }]} numberOfLines={2}>
                  {o.customer_sharing ? t('youAreSharing') : t('shareLiveLocation')}
                </Text>
                <Text style={[s.shareBtn, o.customer_sharing && { backgroundColor: '#FEE2E2', color: '#B91C1C' }]}>
                  {o.customer_sharing ? t('stopSharing') : 'ON'}
                </Text>
              </Tap>
            ) : null}
            {(o.status === 'rejected' || o.status === 'cancelled') && o.payment_status && o.payment_status !== 'unpaid' && (
              <Banner tone="info" icon="return-down-back" text={t('refundNote')} />
            )}
          </>
        }
      />
    </Animated.View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: skinFor('customer').top[0] }}>
      <Backdrop variant="yellow" count={14} />
      <StatusBar style="dark" />
      <OrdersHeader role="customer" title={t('myOrders')} subtitle={t('updatedLive')} onRefresh={() => q.refetch()} />
      <SectionList
        sections={sections}
        keyExtractor={(o) => o.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.brand} />}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 4 }}>
            {all.length > 0 && (
              <Animated.View entering={FadeInDown.duration(300)} style={s.summary}>
                <Summary icon="time-outline" value={String(active.length)} label={t('activeOrders')} />
                <Summary icon="checkmark-done-outline" value={String(history.filter((o) => o.status === 'completed').length)} label={t('status_completed')} />
                <Summary icon="wallet-outline" value={money(spent)} label={t('total')} />
              </Animated.View>
            )}
            {cancel.isError && <Banner tone="error" text={t('somethingWrong')} />}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={s.sectionHead}>
            <Text style={[type.overline, { color: '#3D2600', fontWeight: '900', fontSize: 13 }]}>{section.title}</Text>
            <View style={s.sectionCount}>
              <Text style={s.sectionCountText}>{section.data.length}</Text>
            </View>
          </View>
        )}
        renderItem={({ item, index }) => renderOrder(item, index)}
        ListEmptyComponent={
          q.isPending ? (
            <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />
          ) : (
            <Empty
              icon="bag-handle-outline"
              title={t('noOrders')}
              action={<Btn title={t('startShopping')} icon="compass-outline" size="md" onPress={() => router.navigate('/customer')} style={{ marginTop: 6 }} />}
            />
          )
        }
      />
      <RatingSheet
        visible={!!rating}
        title={t('rateExperience')}
        subtitle={rating?.shop_name}
        initial={rating?.my_rating}
        onClose={() => setRating(null)}
        onSubmit={async (r) => {
          await rate.mutateAsync({ orderId: rating!.id, rating: r });
        }}
      />
    </View>
  );
}

function Summary({ icon, value, label }: { icon: React.ComponentProps<typeof Ionicons>['name']; value: string; label: string }) {
  return (
    <View style={s.sumCell}>
      <Ionicons name={icon} size={18} color={colors.brand} />
      <Text style={s.sumValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={s.sumLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  summary: { flexDirection: 'row', gap: 10 },
  sumCell: { flex: 1, backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 2, boxShadow: '0 4px 14px rgba(15,23,42,0.05)' },
  sumValue: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 4 },
  sumLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18, marginBottom: 10 },
  sectionCount: { backgroundColor: colors.chip, borderRadius: 9, paddingHorizontal: 7, minWidth: 20, alignItems: 'center' },
  sectionCountText: { fontSize: 12, fontWeight: '700', color: colors.inkSoft },
  rated: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', borderRadius: 12, padding: 10 },
  ratedLabel: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  rateCta: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 12 },
  rateText: { flex: 1, fontSize: 14, fontWeight: '800', color: '#B45309' },
  share: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 14, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  shareOn: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  shareText: { flex: 1, fontSize: 13, fontWeight: '800', color: '#1D4ED8' },
  shareBtn: { fontSize: 12, fontWeight: '900', color: '#fff', backgroundColor: '#2563EB', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
}));
