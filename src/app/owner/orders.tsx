import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Banner, Btn, Empty, Tap, type } from '@/components/kit';
import { isActive, OrderCard } from '@/components/OrderCard';
import { OrdersHeader } from '@/components/OrdersHeader';
import { RatingBadge, RatingSheet, Stars } from '@/components/Rating';
import { haptic } from '@/components/ui';
import { usePaymentReceived, useRateCustomer, useSetOrderStatus, useShopOrders } from '@/lib/api/hooks';
import type { OrderRow, OrderStatus } from '@/lib/api/types';
import { callNumber, openDirections } from '@/lib/links';
import { useRouter } from 'expo-router';
import { useApp } from '@/lib/store';
import { Backdrop, LiveDot } from '@/components/Backdrop';
import { colors, themed } from '@/lib/theme';

type Tab = 'pending' | 'active' | 'done';

/** The customer's photo when they added one, otherwise their initials. */
function Avatar({ name, photo }: { name: string; photo?: string | null }) {
  if (photo) return <Image source={{ uri: photo }} style={[s.avatar, { overflow: 'hidden' }]} contentFit="cover" transition={200} />;
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <View style={s.avatar}>
      <Text style={s.avatarText}>{initials}</Text>
    </View>
  );
}

export default function OwnerOrders() {
  const { t } = useApp();
  const q = useShopOrders();
  const move = useSetOrderStatus();
  const rate = useRateCustomer();
  const received = usePaymentReceived();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('pending');
  const [rating, setRating] = useState<OrderRow | null>(null);

  const all = useMemo(() => q.data ?? [], [q.data]);
  const groups: Record<Tab, OrderRow[]> = {
    pending: all.filter((o) => o.status === 'pending'),
    active: all.filter((o) => o.status === 'accepted' || o.status === 'ready'),
    done: all.filter((o) => !isActive(o)),
  };

  const go = (o: OrderRow, status: Exclude<OrderStatus, 'pending' | 'cancelled'>) => {
    haptic(status === 'rejected' ? 'warning' : 'success');
    move.mutate({ id: o.id, status });
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#EEF8EB' }}>
      <Backdrop variant="paper" count={18} glows={false} />
      <StatusBar style="light" />
      <OrdersHeader<Tab>
        title={t('orders')}
        subtitle={t('updatedLive')}
        bell={groups.pending.length}
        onRefresh={() => q.refetch()}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'pending', label: t('tabNewOrders'), count: groups.pending.length, icon: 'notifications', color: '#F97316' },
          { key: 'active', label: t('tabPacking'), count: groups.active.length, icon: 'basket', color: '#3B82F6' },
          { key: 'done', label: t('tabDone'), count: groups.done.length, icon: 'checkmark-done', color: '#16A34A' },
        ]}
      />
      {move.isError && (
        <View style={{ paddingHorizontal: 18, paddingTop: 12 }}>
          <Banner tone="error" text={t('somethingWrong')} />
        </View>
      )}
      <FlatList
        data={groups[tab]}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24, gap: 14 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.brand} />}
        ListEmptyComponent={q.isPending ? <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} /> : <Empty icon="receipt-outline" title={t('noOrders')} />}
        renderItem={({ item: o, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 60).duration(380).springify().damping(18)}>
            <OrderCard
              footer={
                <>
                  {o.payment_status === 'claimed' && (
                    <View style={s.upi}>
                      <Text style={s.upiText}>💜 {t('checkBankUpi')}</Text>
                      {o.payment_ref ? <Text style={s.upiRef}>UTR: {o.payment_ref}</Text> : null}
                      <Btn title={t('paymentReceived')} icon="checkmark-circle" size="sm" loading={received.isPending && received.variables === o.id} onPress={() => received.mutate(o.id)} />
                    </View>
                  )}
                  {isActive(o) && (o.fulfilment === 'delivery' || o.customer_sharing) && (
                    <Tap onPress={() => router.push({ pathname: '/track/[orderId]', params: { orderId: o.id, as: 'owner' } })} style={s.live}>
                      <LiveDot color="#2563EB" size={9} />
                      <Text style={s.liveText} numberOfLines={1}>
                        {o.fulfilment === 'delivery' ? `${t('liveMap')} · ${t('homeDelivery')}` : t('customerOnWay')}
                      </Text>
                      <Ionicons name="map" size={18} color="#2563EB" />
                    </Tap>
                  )}
                </>
              }
              viewer="owner"
              order={o}
              title={o.customer_name}
              avatar={<Avatar name={o.customer_name} photo={o.customer_photo_url} />}
              subtitle={
                <View style={s.subRow}>
                  <Tap onPress={() => callNumber(o.customer_mobile)} haptics={false}>
                    <Text style={s.phone}>+91 {o.customer_mobile}</Text>
                  </Tap>
                  {o.customer_rating_avg != null ? (
                    <RatingBadge value={o.customer_rating_avg} count={o.customer_rating_count} />
                  ) : (
                    <Text style={s.newCust}>{t('newCustomer')}</Text>
                  )}
                </View>
              }
              rating={
                o.status === 'completed' ? (
                  <View style={{ gap: 8 }}>
                    {o.their_rating && (
                      <View style={s.review}>
                        <Text style={s.reviewLabel}>{t('reviews')}</Text>
                        <Stars value={o.their_rating.stars} size={14} showValue={false} />
                        {o.their_rating.comment ? (
                          <Text style={[type.small, { flex: 1 }]} numberOfLines={2}>
                            “{o.their_rating.comment}”
                          </Text>
                        ) : null}
                      </View>
                    )}
                    {o.my_rating ? (
                      <Tap onPress={() => setRating(o)} style={s.rated} haptics={false}>
                        <Text style={s.ratedLabel}>{t('yourRating')}</Text>
                        <Stars value={o.my_rating.stars} size={14} showValue={false} />
                        <View style={{ flex: 1 }} />
                        <Ionicons name="create-outline" size={16} color={colors.faint} />
                      </Tap>
                    ) : (
                      <Tap onPress={() => setRating(o)} style={s.rateCta}>
                        <Ionicons name="star" size={18} color="#F59E0B" />
                        <Text style={s.rateText}>{t('rateCustomer')}</Text>
                        <Ionicons name="chevron-forward" size={16} color="#B45309" />
                      </Tap>
                    )}
                  </View>
                ) : undefined
              }
              actions={
                o.status === 'pending' ? (
                  <>
                    <Btn title={t('reject')} variant="danger" size="md" style={{ flex: 1 }} onPress={() => go(o, 'rejected')} />
                    <Btn title={t('accept')} icon="checkmark" size="md" style={{ flex: 1.4 }} onPress={() => go(o, 'accepted')} />
                  </>
                ) : o.status === 'accepted' ? (
                  o.fulfilment === 'delivery' ? (
                    <Btn title={t('markOutForDelivery')} icon="bicycle" size="md" style={{ flex: 1 }} onPress={() => go(o, 'ready')} />
                  ) : (
                    <Btn title={t('markReady')} icon="bag-check-outline" size="md" style={{ flex: 1 }} onPress={() => go(o, 'ready')} />
                  )
                ) : o.status === 'ready' ? (
                  o.fulfilment === 'delivery' ? (
                    <>
                      {o.delivery_latitude != null && o.delivery_longitude != null && (
                        <Btn
                          title={t('navigate')}
                          icon="navigate"
                          variant="secondary"
                          size="md"
                          style={{ flex: 1 }}
                          onPress={() => openDirections({ latitude: o.delivery_latitude!, longitude: o.delivery_longitude! }, o.delivery_address ?? '')}
                        />
                      )}
                      <Btn title={t('markDelivered')} icon="checkmark-done" size="md" style={{ flex: 1.2 }} onPress={() => go(o, 'completed')} />
                    </>
                  ) : (
                    <Btn title={t('markPicked')} icon="checkmark-done" size="md" style={{ flex: 1 }} onPress={() => go(o, 'completed')} />
                  )
                ) : undefined
              }
            />
          </Animated.View>
        )}
      />
      <RatingSheet
        visible={!!rating}
        title={t('rateCustomerQuestion')}
        subtitle={rating?.customer_name}
        initial={rating?.my_rating}
        onClose={() => setRating(null)}
        onSubmit={async (r) => {
          await rate.mutateAsync({ orderId: rating!.id, rating: r });
        }}
      />
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingVertical: 14, flexWrap: 'wrap' },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.brandSoft },
  avatarText: { fontSize: 16, fontWeight: '800', color: '#fff' },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2, flexWrap: 'wrap' },
  phone: { fontSize: 13, fontWeight: '700', color: colors.brand },
  newCust: { fontSize: 11, fontWeight: '700', color: colors.muted, backgroundColor: colors.chip, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, overflow: 'hidden' },
  review: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.bg, borderRadius: 12, padding: 10 },
  reviewLabel: { fontSize: 12, fontWeight: '700', color: colors.inkSoft },
  rated: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', borderRadius: 12, padding: 10 },
  ratedLabel: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  rateCta: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 12 },
  rateText: { flex: 1, fontSize: 14, fontWeight: '800', color: '#B45309' },
  upi: { gap: 8, padding: 12, borderRadius: 14, backgroundColor: '#F5F3FF', borderWidth: 1, borderColor: '#DDD6FE' },
  upiText: { fontSize: 13, fontWeight: '800', color: '#5B21B6', lineHeight: 18 },
  upiRef: { fontSize: 12, fontWeight: '700', color: '#7C3AED' },
  live: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  liveText: { flex: 1, fontSize: 14, fontWeight: '900', color: '#1D4ED8' },
}));
