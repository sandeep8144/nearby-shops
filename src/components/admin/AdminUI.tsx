import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap, type } from '@/components/kit';
import type { IconName } from '@/components/ui';
import type { OrderStatus } from '@/lib/api/types';
import { colors } from '@/lib/theme';

export const STATUS_TONE: Record<OrderStatus, 'neutral' | 'good' | 'bad' | 'warn' | 'info'> = {
  pending: 'warn',
  accepted: 'info',
  ready: 'good',
  completed: 'neutral',
  rejected: 'bad',
  cancelled: 'bad',
};

/** Admin page: centred, max-width column that reads well on phone and desktop browser. */
export function AdminPage({
  title,
  subtitle,
  right,
  children,
  refreshing,
  onRefresh,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#F1F5F9' }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 40, alignItems: 'center' }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
    >
      <View style={a.page}>
        <View style={a.head}>
          <View style={{ flex: 1 }}>
            <Text style={a.kicker}>ADMIN</Text>
            <Text style={type.display}>{title}</Text>
            {subtitle ? <Text style={type.small}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
        {children}
      </View>
    </ScrollView>
  );
}

export function AdminSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <View style={a.search}>
      <Ionicons name="search" size={18} color={colors.faint} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.faint} style={a.searchInput} autoCorrect={false} autoCapitalize="none" />
      {value ? (
        <Tap onPress={() => onChange('')} haptics={false}>
          <Ionicons name="close-circle" size={18} color={colors.faint} />
        </Tap>
      ) : null}
    </View>
  );
}

export function StatCard({ icon, label, value, sub, tint = colors.brand, index = 0 }: { icon: IconName; label: string; value: string; sub?: string; tint?: string; index?: number }) {
  return (
    <Animated.View entering={FadeInDown.delay(index * 50).duration(300)} style={a.stat}>
      <View style={[a.statIcon, { backgroundColor: tint + '1A' }]}>
        <Ionicons name={icon} size={18} color={tint} />
      </View>
      <Text style={a.statValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={a.statLabel} numberOfLines={1}>
        {label}
      </Text>
      {sub ? (
        <Text style={a.statSub} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </Animated.View>
  );
}

export function Panel({ title, right, children, style }: { title?: string; right?: React.ReactNode; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[a.panel, style]}>
      {(title || right) && (
        <View style={a.panelHead}>
          {title ? <Text style={type.heading}>{title}</Text> : <View />}
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function ListRow({ children, onPress, last }: { children: React.ReactNode; onPress?: () => void; last?: boolean }) {
  return (
    <Tap onPress={onPress} disabled={!onPress} haptics={false} style={[a.row, !last && a.rowLine]}>
      {children}
    </Tap>
  );
}

export function Pill({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'good' | 'bad' | 'warn' | 'info' }) {
  const c = {
    neutral: { bg: colors.chip, fg: colors.inkSoft },
    good: { bg: colors.openSoft, fg: '#15803D' },
    bad: { bg: colors.closedSoft, fg: '#B91C1C' },
    warn: { bg: colors.warnSoft, fg: '#B45309' },
    info: { bg: '#DBEAFE', fg: '#1D4ED8' },
  }[tone];
  return (
    <View style={[a.pill, { backgroundColor: c.bg }]}>
      <Text style={[a.pillText, { color: c.fg }]}>{text}</Text>
    </View>
  );
}

export function Loading() {
  return <ActivityIndicator style={{ marginVertical: 40 }} color={colors.brand} />;
}

/**
 * Single-series bar chart (one brand hue, so no legend — the title names it).
 * Thin bars with rounded tops anchored to a shared baseline, 2px gaps, recessive grid,
 * tap/hover a bar to read its value; today and the peak day are labelled directly.
 */
export function BarChart({ data, format = (n) => String(n), height = 150 }: { data: { label: string; value: number }[]; format?: (n: number) => string; height?: number }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const peak = data.findIndex((d) => d.value === max && d.value > 0);
  const last = data.length - 1;
  const shown = active ?? last;
  return (
    <View style={{ gap: 8 }}>
      <View style={a.chartRead}>
        <Text style={a.chartValue}>{format(data[shown]?.value ?? 0)}</Text>
        <Text style={type.small}>{data[shown]?.label}</Text>
      </View>
      <View style={[a.chart, { height }]}>
        {[0.5, 1].map((g) => (
          <View key={g} style={[a.grid, { bottom: g * (height - 18) }]} />
        ))}
        <View style={a.bars}>
          {data.map((d, i) => {
            const h = d.value > 0 ? Math.max(4, (d.value / max) * (height - 18)) : 0;
            const on = i === shown;
            return (
              <Tap key={d.label} onPress={() => setActive(i)} onHoverIn={() => setActive(i)} haptics={false} style={a.barSlot}>
                {(i === peak || i === last) && d.value > 0 && <Text style={a.barLabel}>{format(d.value)}</Text>}
                <View style={[a.bar, { height: h, backgroundColor: on ? colors.brandDark : colors.brand, opacity: on ? 1 : 0.75 }]} />
              </Tap>
            );
          })}
        </View>
        <View style={a.baseline} />
      </View>
      <View style={a.axis}>
        <Text style={a.axisText}>{data[0]?.label}</Text>
        <Text style={a.axisText}>{data[last]?.label}</Text>
      </View>
    </View>
  );
}

export const a = StyleSheet.create({
  page: { width: '100%', maxWidth: 1100, paddingHorizontal: 16, gap: 16 },
  head: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.brand },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink },
  stat: { flexGrow: 1, flexBasis: 150, backgroundColor: colors.card, borderRadius: 16, padding: 14, gap: 2, borderWidth: 1, borderColor: colors.line },
  statIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 },
  statLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  statSub: { fontSize: 11, color: colors.faint },
  panel: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 12 },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, alignSelf: 'flex-start' },
  pillText: { fontSize: 11, fontWeight: '700' },
  chartRead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  chartValue: { fontSize: 24, fontWeight: '800', color: colors.ink },
  chart: { position: 'relative', justifyContent: 'flex-end' },
  grid: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.line, opacity: 0.6 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, flex: 1 },
  barSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  bar: { width: '70%', maxWidth: 26, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barLabel: { fontSize: 10, fontWeight: '700', color: colors.inkSoft, marginBottom: 3 },
  baseline: { height: 1, backgroundColor: colors.faint },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { fontSize: 11, color: colors.muted },
});
