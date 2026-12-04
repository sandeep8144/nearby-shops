import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Tap } from '@/components/kit';
import { isActive } from '@/components/OrderCard';
import type { IconName } from '@/components/ui';
import { useMyOrders } from '@/lib/api/hooks';
import type { OrderStatus } from '@/lib/api/types';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';

const LOOK: Partial<Record<OrderStatus, { bg: string; fg: string; icon: IconName }>> = {
  pending: { bg: colors.warnSoft, fg: '#B45309', icon: 'time-outline' },
  accepted: { bg: '#DBEAFE', fg: '#1D4ED8', icon: 'checkmark-circle-outline' },
  ready: { bg: '#DCFCE7', fg: '#15803D', icon: 'bag-check' },
};

function ReadyPulse() {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1);
  }, [p]);
  const st = useAnimatedStyle(() => ({ opacity: 0.5 * (1 - p.value), transform: [{ scale: 1 + p.value * 0.9 }] }));
  return <Animated.View style={[s.pulse, st]} />;
}

/** Live strip of the customer's current orders — a ready order stands out until it is picked up. */
export function ActiveOrdersStrip() {
  const { t } = useApp();
  const router = useRouter();
  const orders = (useMyOrders().data ?? []).filter(isActive);
  if (orders.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }} style={{ marginHorizontal: -18 }}>
      <View style={{ width: 8 }} />
      {orders.map((o, i) => {
        const look = LOOK[o.status] ?? LOOK.pending!;
        return (
          <Animated.View key={o.id} entering={FadeInDown.delay(i * 60).duration(300)}>
            <Tap onPress={() => router.navigate('/customer/orders')} style={[s.card, { backgroundColor: look.bg }]}>
              <View style={s.iconWrap}>
                {o.status === 'ready' && <ReadyPulse />}
                <View style={[s.icon, { backgroundColor: look.fg }]}>
                  <Ionicons name={look.icon} size={16} color="#fff" />
                </View>
              </View>
              <View style={{ maxWidth: 220 }}>
                <Text style={[s.status, { color: look.fg }]}>{t(`status_${o.status}`)}</Text>
                <Text style={s.title} numberOfLines={1}>
                  {t('activeOrderStrip', { code: o.code, shop: o.shop_name ?? '' })}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={look.fg} />
            </Tap>
          </Animated.View>
        );
      })}
      <View style={{ width: 8 }} />
    </ScrollView>
  );
}

const s = themed(() => StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16 },
  iconWrap: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  pulse: { position: 'absolute', width: 32, height: 32, borderRadius: 16, backgroundColor: '#16A34A' },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  status: { fontSize: 12, fontWeight: '800' },
  title: { fontSize: 14, fontWeight: '700', color: colors.ink },
}));
