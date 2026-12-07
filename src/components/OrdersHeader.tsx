import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/lib/store';
import { colors, gradients, themed } from '@/lib/theme';
import { Backdrop } from './Backdrop';
import { RefreshButton, Tap } from './kit';
import type { IconName } from './ui';

/** Small green dot that breathes: data on this screen updates by itself. */
function LiveDot() {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1);
  }, [p]);
  const halo = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - p.value), transform: [{ scale: 1 + p.value * 1.8 }] }));
  return (
    <View style={s.live}>
      <View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[s.liveDot, { position: 'absolute' }, halo]} />
        <View style={s.liveDot} />
      </View>
      <LiveText />
    </View>
  );
}
function LiveText() {
  const { t } = useApp();
  return <Text style={s.liveText}>{t('live')}</Text>;
}

/** A shop bell that rings whenever the number of new orders goes up. */
function Bell({ count }: { count: number }) {
  const r = useSharedValue(0);
  useEffect(() => {
    if (count > 0)
      r.value = withSequence(
        ...[18, -16, 14, -10, 6, 0].map((deg) => withTiming(deg, { duration: 90 })),
      );
  }, [count, r]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <View style={s.bellWrap}>
      <Animated.View style={st}>
        <Ionicons name={count > 0 ? 'notifications' : 'notifications-outline'} size={20} color="#fff" />
      </Animated.View>
      {count > 0 && (
        <View style={s.bellBadge}>
          <Text style={s.bellBadgeText}>{count}</Text>
        </View>
      )}
    </View>
  );
}

export type OrdersTab<K extends string> = { key: K; label: string; count: number; icon: IconName; color?: string };

/**
 * Gradient header for order screens: title, live indicator, bell, and tabs whose white pill
 * slides to the chosen tab.
 */
export function OrdersHeader<K extends string>({
  title,
  subtitle,
  tabs,
  value,
  onChange,
  onRefresh,
  bell,
  role = 'owner',
}: {
  role?: 'customer' | 'owner';
  title: string;
  subtitle?: string;
  tabs?: OrdersTab<K>[];
  value?: K;
  onChange?: (k: K) => void;
  onRefresh: () => unknown;
  bell?: number;
}) {
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const idx = Math.max(0, tabs?.findIndex((x) => x.key === value) ?? 0);
  const x = useSharedValue(idx);
  useEffect(() => {
    x.value = withSpring(idx, { damping: 18, stiffness: 200 });
  }, [idx, x]);
  const n = tabs?.length ?? 1;
  const cust = role === 'customer';
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: (x.value * w) / n }] }));

  return (
    <View style={[s.hero, { paddingTop: insets.top + 12 }, cust && s.heroCust]}>
      {/* Owners: animated green signboard. Customers: sits on the screen's animated yellow. */}
      {!cust && <Backdrop variant="green" count={6} />}
      <View style={s.top}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[s.title, cust && s.titleCust]}>{title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <LiveDot />
            {subtitle ? <Text style={[s.sub, cust && { color: '#3D2600' }]}>{subtitle}</Text> : null}
          </View>
        </View>
        {bell !== undefined && <Bell count={bell} />}
        <RefreshButton onPress={onRefresh} tint={cust ? '#1A1A1A' : '#fff'} bg={cust ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.16)'} />
      </View>

      {tabs && (
        <View style={s.tabs} onLayout={(e) => setW(e.nativeEvent.layout.width - 8)}>
          {w > 0 && <Animated.View style={[s.pill, { width: w / n }, pill]} />}
          {tabs.map((tab) => {
            const on = tab.key === value;
            return (
              <Tap key={tab.key} onPress={() => onChange?.(tab.key)} style={s.tab} accessibilityRole="tab" accessibilityLabel={`${tab.label}: ${tab.count}`}>
                {/* Big picture + full word underneath, so the tab is clear even without reading well */}
                <View style={[s.tabIcon, { backgroundColor: on ? (tab.color ?? gradients.ownerHero[1]) : 'rgba(255,255,255,0.16)' }]}>
                  <Ionicons name={tab.icon} size={20} color="#fff" />
                  {tab.count > 0 && (
                    <View style={[s.count, { borderColor: on ? '#fff' : 'transparent' }]}>
                      <Text style={s.countText}>{tab.count}</Text>
                    </View>
                  )}
                </View>
                <Text style={[s.tabText, on && { color: colors.ink }]} numberOfLines={2}>
                  {tab.label}
                </Text>
              </Tap>
            );
          })}
        </View>
      )}
    </View>
  );
}

const s = themed(() =>
  StyleSheet.create({
    hero: { paddingHorizontal: 18, paddingBottom: 18, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: 'hidden', gap: 16, backgroundColor: '#0B7A3B' },
    heroCust: { backgroundColor: 'transparent', borderBottomWidth: 1, borderBottomColor: 'rgba(61,38,0,0.15)', borderRadius: 0, paddingBottom: 14 },
    titleCust: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', textShadowColor: '#3D2600', textShadowOffset: { width: 2, height: 3 }, textShadowRadius: 0.5 },
    glowA: { position: 'absolute', right: -50, top: -60, width: 190, height: 190, borderRadius: 95, backgroundColor: 'rgba(255,255,255,0.08)' },
    glowB: { position: 'absolute', left: -40, bottom: -70, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.06)' },
    top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    title: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.6 },
    sub: { color: 'rgba(255,255,255,0.8)', fontSize: 12.5, fontWeight: '600' },
    live: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.18)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
    liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4ADE80' },
    liveText: { color: '#fff', fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
    bellWrap: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
    bellBadge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
    bellBadgeText: { color: '#fff', fontSize: 10, fontWeight: '900' },
    tabs: { flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.18)' },
    pill: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 12, backgroundColor: '#fff' },
    tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 10, paddingHorizontal: 4 },
    tabIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    tabText: { color: '#fff', fontSize: 13, fontWeight: '800', textAlign: 'center', lineHeight: 16 },
    count: { position: 'absolute', top: -5, right: -9, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
    countText: { color: '#fff', fontSize: 11.5, fontWeight: '900' },
  }),
);
