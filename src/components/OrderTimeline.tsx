import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import type { OrderRow } from '@/lib/api/types';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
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
  const st = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - p.value), transform: [{ scale: 1 + p.value * 0.9 }] }));
  return <Animated.View style={[s.pulse, st]} />;
}

/**
 * Pickup journey with the time of every step:
 * Placed 10:02 → Accepted 10:05 → Ready 10:21 → Picked up 10:34
 */
export function OrderTimeline({ order }: { order: OrderRow }) {
  const { t } = useApp();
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
  const steps: { key: string; label: string; at: string | null; icon: IconName }[] = [
    { key: 'pending', label: t('placedAt'), at: order.created_at, icon: 'receipt-outline' },
    { key: 'accepted', label: t('acceptedAt'), at: order.accepted_at, icon: 'checkmark' },
    { key: 'ready', label: t('readyAt'), at: order.ready_at, icon: 'bag-check-outline' },
    { key: 'completed', label: t('pickedUpAt'), at: order.completed_at, icon: 'checkmark-done' },
  ];
  const idx = ['pending', 'accepted', 'ready', 'completed'].indexOf(order.status);
  return (
    <View style={s.row}>
      {steps.map((st, i) => {
        const done = i <= idx;
        const current = i === idx && order.status !== 'completed';
        return (
          <React.Fragment key={st.key}>
            <View style={s.step}>
              <View style={s.nodeWrap}>
                {current && <Pulse />}
                <View style={[s.node, done && s.nodeDone]}>
                  <Ionicons name={st.icon} size={13} color={done ? '#fff' : colors.faint} />
                </View>
              </View>
              <Text style={[s.label, done && { color: colors.ink }]} numberOfLines={1}>
                {st.label}
              </Text>
              <Text style={s.time}>{done ? clock(st.at) : ' '}</Text>
            </View>
            {i < steps.length - 1 && <View style={[s.bar, i < idx && s.barDone]} />}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  step: { alignItems: 'center', width: 64, gap: 4 },
  nodeWrap: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  pulse: { position: 'absolute', width: 30, height: 30, borderRadius: 15, backgroundColor: colors.brand },
  node: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeDone: { backgroundColor: colors.brand, borderColor: colors.brand },
  bar: { flex: 1, height: 2, backgroundColor: colors.line, marginTop: 14, borderRadius: 1 },
  barDone: { backgroundColor: colors.brand },
  label: { fontSize: 11, fontWeight: '700', color: colors.faint },
  time: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  closed: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.closedSoft, padding: 10, borderRadius: 12 },
  closedText: { color: '#B91C1C', fontWeight: '700', fontSize: 13 },
});
