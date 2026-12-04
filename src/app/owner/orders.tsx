import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Btn, Empty, FilterChip, RefreshButton, Tap, type } from '@/components/kit';
import { isActive, OrderCard } from '@/components/OrderCard';
import { RatingBadge, RatingSheet, Stars } from '@/components/Rating';
import { haptic } from '@/components/ui';
import { useRateCustomer, useSetOrderStatus, useShopOrders } from '@/lib/api/hooks';
import type { OrderRow, OrderStatus } from '@/lib/api/types';
import { callNumber } from '@/lib/links';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

type Tab = 'pending' | 'active' | 'done';

function Avatar({ name }: { name: string }) {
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
  const insets = useSafeAreaInsets();
  const q = useShopOrders();
  const move = useSetOrderStatus();
  const rate = useRateCustomer();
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
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 10 }}>
      <StatusBar style="dark" />
      <View style={{ paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.display}>{t('orders')}</Text>
          <Text style={type.small}>{t('updatedLive')}</Text>
        </View>
        <RefreshButton spinning={q.isFetching} onPress={() => q.refetch()} />
      </View>
      <View style={s.tabs}>
        <FilterChip label={t('pending')} count={groups.pending.length} active={tab === 'pending'} onPress={() => setTab('pending')} />
        <FilterChip label={t('activeOrders')} count={groups.active.length} active={tab === 'active'} onPress={() => setTab('active')} />
        <FilterChip label={t('orderHistory')} count={groups.done.length} active={tab === 'done'} onPress={() => setTab('done')} />
      </View>
      {move.isError && (
        <View style={{ paddingHorizontal: 18, paddingBottom: 8 }}>
          <Banner tone="error" text={t('somethingWrong')} />
        </View>
      )}
      <FlatList
        data={groups[tab]}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 24, gap: 12 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.brand} />}
        ListEmptyComponent={q.isPending ? <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} /> : <Empty icon="receipt-outline" title={t('noOrders')} />}
        renderItem={({ item: o, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 50).duration(300)}>
            <OrderCard
              order={o}
              title={o.customer_name}
              avatar={<Avatar name={o.customer_name} />}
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
                  <Btn title={t('markReady')} icon="bag-check-outline" size="md" style={{ flex: 1 }} onPress={() => go(o, 'ready')} />
                ) : o.status === 'ready' ? (
                  <Btn title={t('markPicked')} icon="checkmark-done" size="md" style={{ flex: 1 }} onPress={() => go(o, 'completed')} />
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

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingVertical: 14, flexWrap: 'wrap' },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '800', color: colors.brand },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  phone: { fontSize: 13, fontWeight: '700', color: colors.brand },
  newCust: { fontSize: 11, fontWeight: '700', color: colors.muted, backgroundColor: colors.chip, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, overflow: 'hidden' },
  review: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.bg, borderRadius: 12, padding: 10 },
  reviewLabel: { fontSize: 12, fontWeight: '700', color: colors.inkSoft },
  rated: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', borderRadius: 12, padding: 10 },
  ratedLabel: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  rateCta: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 12 },
  rateText: { flex: 1, fontSize: 14, fontWeight: '800', color: '#B45309' },
});
