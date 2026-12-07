import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import type { OrderStatus } from '@/lib/api/types';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import { Tap } from './kit';
import type { IconName } from './ui';

/** Open/closed pill. The dot breathes softly while open. */
export function OpenPill({ open, size = 'md' }: { open: boolean; size?: 'sm' | 'md' }) {
  const { t } = useApp();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = open ? withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false) : 0;
  }, [open, p]);
  const halo = useAnimatedStyle(() => ({ opacity: open ? 0.5 * (1 - p.value) : 0, transform: [{ scale: 1 + p.value * 1.6 }] }));
  const c = open ? colors.open : colors.closed;
  return (
    <View style={[s.pill, { backgroundColor: open ? colors.openSoft : colors.closedSoft }, size === 'sm' && { paddingVertical: 3, paddingHorizontal: 8 }]}>
      <View style={{ width: 7, height: 7, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[s.dot, { backgroundColor: c, position: 'absolute' }, halo]} />
        <View style={[s.dot, { backgroundColor: c }]} />
      </View>
      <Text style={[s.pillText, { color: open ? '#15803D' : '#B91C1C' }, size === 'sm' && { fontSize: 11 }]}>{open ? t('open') : t('closed')}</Text>
    </View>
  );
}

export function QtyStepper({
  label,
  onMinus,
  onPlus,
  onLabelPress,
  compact,
}: {
  label: string;
  onMinus: () => void;
  onPlus: () => void;
  /** Tapping the amount opens a picker (any amount: 50 g, 100 g, 30 pc…). */
  onLabelPress?: () => void;
  compact?: boolean;
}) {
  return (
    <View style={[s.stepper, compact && { height: 34 }]}>
      <Tap onPress={onMinus} style={s.stepBtn}>
        <Ionicons name="remove" size={18} color="#fff" />
      </Tap>
      {onLabelPress ? (
        <Tap onPress={onLabelPress} haptics={false} style={{ flexShrink: 1 }} accessibilityLabel={label}>
          <Text style={[s.stepText, { textDecorationLine: 'underline' }]} numberOfLines={1}>
            {label}
          </Text>
        </Tap>
      ) : (
        <Text style={s.stepText} numberOfLines={1}>
          {label}
        </Text>
      )}
      <Tap onPress={onPlus} style={s.stepBtn}>
        <Ionicons name="add" size={18} color="#fff" />
      </Tap>
    </View>
  );
}

const STATUS = themed<Record<OrderStatus, { fg: string; bg: string; icon: IconName }>>(() => ({
  pending: { fg: '#B45309', bg: colors.warnSoft, icon: 'time-outline' },
  accepted: { fg: '#1D4ED8', bg: '#DBEAFE', icon: 'checkmark-outline' },
  ready: { fg: '#15803D', bg: colors.openSoft, icon: 'bag-check-outline' },
  completed: { fg: colors.inkSoft, bg: colors.chip, icon: 'checkmark-done-outline' },
  rejected: { fg: '#B91C1C', bg: colors.closedSoft, icon: 'close-circle-outline' },
  cancelled: { fg: '#B91C1C', bg: colors.closedSoft, icon: 'close-circle-outline' },
}));

export function OrderStatusBadge({ status, delivery }: { status: OrderStatus; delivery?: boolean }) {
  const { t } = useApp();
  const c = STATUS[status];
  const label = delivery && status === 'ready' ? t('status_out') : delivery && status === 'completed' ? t('status_delivered') : t(`status_${status}`);
  return (
    <View style={[s.pill, { backgroundColor: c.bg }]}>
      <Ionicons name={c.icon} size={13} color={c.fg} />
      <Text style={[s.pillText, { color: c.fg }]}>{label}</Text>
    </View>
  );
}

const FLOW: OrderStatus[] = ['pending', 'accepted', 'ready', 'completed'];
const FLOW_ICON: IconName[] = ['receipt-outline', 'checkmark', 'bag-check-outline', 'checkmark-done'];

/** Pickup journey: placed → accepted → ready → picked up. */
export function OrderSteps({ status }: { status: OrderStatus }) {
  const idx = FLOW.indexOf(status);
  if (idx < 0) return null;
  return (
    <View style={s.steps}>
      {FLOW.map((st, i) => (
        <React.Fragment key={st}>
          <View style={[s.node, i <= idx && { backgroundColor: colors.brand, borderColor: colors.brand }]}>
            <Ionicons name={FLOW_ICON[i]} size={13} color={i <= idx ? '#fff' : colors.faint} />
          </View>
          {i < FLOW.length - 1 && <View style={[s.bar, i < idx && { backgroundColor: colors.brand }]} />}
        </React.Fragment>
      ))}
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '700' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 38, borderRadius: 12, backgroundColor: colors.brand, overflow: 'hidden' },
  stepBtn: { width: 34, height: '100%', alignItems: 'center', justifyContent: 'center' },
  stepText: { color: '#fff', fontWeight: '800', fontSize: 13, minWidth: 52, textAlign: 'center' },
  steps: { flexDirection: 'row', alignItems: 'center' },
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
  bar: { flex: 1, height: 2, backgroundColor: colors.line, marginHorizontal: 4, borderRadius: 1 },
}));
