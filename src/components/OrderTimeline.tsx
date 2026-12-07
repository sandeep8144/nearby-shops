import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import type { OrderRow } from '@/lib/api/types';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import type { IconName } from './ui';

export function clock(iso: string | null | undefined) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function dateLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return clock(iso);
  if (d.toDateString() === y.toDateString()) return `Yesterday · ${clock(iso)}`;
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · ${clock(iso)}`;
}

/** Pulsing ring around the current step. */
function Pulse() {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withRepeat(withTiming(1, { duration: 1500, easing: Easing.out(Easing.quad) }), -1);
  }, [p]);
  const st = useAnimatedStyle(() => ({ opacity: 0.5 * (1 - p.value), transform: [{ scale: 1 + p.value * 0.9 }] }));
  return <Animated.View style={[s.pulse, st]} />;
}

const FLOW = ['pending', 'accepted', 'ready', 'completed'] as const;

/**
 * Pickup journey drawn as a track: the line fills up to the current step and a little figure
 * walks along it (bag being packed → ready → picked up). Each step shows its time.
 */
export function OrderTimeline({ order }: { order: OrderRow }) {
  const { t } = useApp();
  const [w, setW] = useState(0);
  const idx = FLOW.indexOf(order.status as (typeof FLOW)[number]);
  const progress = useSharedValue(0);
  const bob = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(Math.max(idx, 0) / (FLOW.length - 1), { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [idx, progress]);
  useEffect(() => {
    bob.value = withRepeat(withSequence(withTiming(1, { duration: 380 }), withTiming(0, { duration: 380 })), -1);
  }, [bob]);

  // Track runs between the centres of the first and last step (each step is 1/4 of the width).
  const inset = w / FLOW.length / 2;
  const span = Math.max(w - inset * 2, 0);
  const fill = useAnimatedStyle(() => ({ width: progress.value * span }));
  const walker = useAnimatedStyle(() => ({ transform: [{ translateX: inset + progress.value * span - 11 }, { translateY: -bob.value * 2 }] }));

  if (order.status === 'rejected' || order.status === 'cancelled') {
    return (
      <View style={s.closed}>
        <Ionicons name="close-circle" size={18} color={colors.closed} />
        <Text style={s.closedText}>
          {t(`status_${order.status}`)} · {clock(order.closed_at ?? order.updated_at)}
        </Text>
      </View>
    );
  }

  const steps: { label: string; at: string | null; icon: IconName }[] = [
    { label: t('placedAt'), at: order.created_at, icon: 'receipt-outline' },
    { label: t('acceptedAt'), at: order.accepted_at, icon: 'checkmark' },
    { label: order.fulfilment === 'delivery' ? t('status_out') : t('readyAt'), at: order.ready_at, icon: order.fulfilment === 'delivery' ? 'bicycle' : 'bag-check-outline' },
    { label: order.fulfilment === 'delivery' ? t('status_delivered') : t('pickedUpAt'), at: order.completed_at, icon: 'checkmark-done' },
  ];
  const done = order.status === 'completed';
  const walkerIcon: React.ComponentProps<typeof MaterialCommunityIcons>['name'] =
    order.status === 'pending' ? 'clipboard-text-clock-outline' : order.status === 'accepted' ? 'basket-fill' : order.status === 'ready' ? (order.fulfilment === 'delivery' ? 'moped' : 'walk') : 'hand-okay';

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {/* walker above the track */}
      {w > 0 && !done && (
        <Animated.View style={[s.walker, walker]}>
          <MaterialCommunityIcons name={walkerIcon} size={16} color={colors.brand} />
        </Animated.View>
      )}
      <View style={[s.trackWrap, { marginTop: done ? 0 : 20 }]}>
        <View style={[s.track, { left: inset, right: inset }]} />
        <Animated.View style={[s.trackFill, { left: inset }, fill]} />
        <View style={s.row}>
          {steps.map((st, i) => {
            const reached = i <= idx;
            const current = i === idx && !done;
            return (
              <View key={i} style={s.step}>
                <View style={s.nodeWrap}>
                  {current && <Pulse />}
                  <View style={[s.node, reached && s.nodeDone]}>
                    <Ionicons name={st.icon} size={12} color={reached ? '#fff' : colors.faint} />
                  </View>
                </View>
                <Text style={[s.label, reached && { color: colors.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {st.label}
                </Text>
                <Text style={s.time}>{reached ? clock(st.at) : ' '}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const s = themed(() =>
  StyleSheet.create({
    trackWrap: { position: 'relative' },
    track: { position: 'absolute', top: 13, height: 4, borderRadius: 2, backgroundColor: colors.line },
    trackFill: { position: 'absolute', top: 13, height: 4, borderRadius: 2, backgroundColor: colors.brand },
    walker: { position: 'absolute', top: 0, left: 0, width: 22, height: 20, alignItems: 'center' },
    row: { flexDirection: 'row' },
    step: { flex: 1, alignItems: 'center', gap: 3 },
    nodeWrap: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
    pulse: { position: 'absolute', width: 30, height: 30, borderRadius: 15, backgroundColor: colors.brand },
    node: {
      width: 26,
      height: 26,
      borderRadius: 13,
      borderWidth: 1.5,
      borderColor: colors.line,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    nodeDone: { backgroundColor: colors.brand, borderColor: colors.brand },
    label: { fontSize: 10.5, fontWeight: '700', color: colors.faint, paddingHorizontal: 2 },
    time: { fontSize: 10.5, color: colors.muted, fontWeight: '600' },
    closed: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.closedSoft, padding: 10, borderRadius: 12 },
    closedText: { color: '#B91C1C', fontWeight: '700', fontSize: 13 },
  }),
);
