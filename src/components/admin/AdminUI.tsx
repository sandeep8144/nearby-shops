import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap, type } from '@/components/kit';
import type { IconName } from '@/components/ui';
import type { OrderStatus } from '@/lib/api/types';
import { ROLE_LABEL } from '@/lib/api/admin';
import { useAuth } from '@/lib/auth';
import { colors, themed } from '@/lib/theme';

/** The admin console has its own look (deep indigo), independent of the shop/customer theme. */
export const ADMIN = {
  bg: '#EEF0F7',
  accent: '#6366F1',
  accentDark: '#4338CA',
  accentSoft: '#EEF0FF',
  hero: ['#0B1022', '#1E1B4B', '#3730A3'] as const,
};

export const STATUS_TONE: Record<OrderStatus, 'neutral' | 'good' | 'bad' | 'warn' | 'info'> = {
  pending: 'warn',
  accepted: 'info',
  ready: 'good',
  completed: 'neutral',
  rejected: 'bad',
  cancelled: 'bad',
};

/** Slowly drifting light in the header (an aurora over the console). */
function Aurora({ size, top, left, color, delay }: { size: number; top: number; left: number; color: string; delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 6000, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [v, delay]);
  const st = useAnimatedStyle(() => ({ opacity: 0.35 + v.value * 0.35, transform: [{ translateX: v.value * 40 }, { translateY: v.value * -12 }, { scale: 1 + v.value * 0.15 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top, left, width: size, height: size, borderRadius: size / 2, backgroundColor: color }, st]} />;
}

/** Signed-in admin: initials + role, opens the Team page. */
function MeChip() {
  const { admin } = useAuth();
  const router = useRouter();
  if (!admin) return null;
  const initials = admin.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <Tap onPress={() => admin.role !== 'viewer' && router.push('/admin/team')} style={a.me}>
      <LinearGradient colors={['#A5B4FC', '#6366F1']} style={a.meAvatar}>
        <Text style={a.meInitials}>{initials}</Text>
      </LinearGradient>
      <View>
        <Text style={a.meName} numberOfLines={1}>
          {admin.name}
        </Text>
        <Text style={a.meRole}>{admin.role === 'pending' ? 'Waiting' : ROLE_LABEL[admin.role ?? 'owner']}</Text>
      </View>
    </Tap>
  );
}

/** Admin page: animated console header, then a centred max-width column (phone and desktop). */
export function AdminPage({
  title,
  subtitle,
  right,
  children,
  refreshing,
  onRefresh,
  back,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  back?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: ADMIN.bg }}
      contentContainerStyle={{ paddingBottom: 40, alignItems: 'center' }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor="#fff" /> : undefined}
    >
      <StatusBar style="light" />
      <LinearGradient colors={ADMIN.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[a.hero, { paddingTop: insets.top + 14 }]}>
        <Aurora size={260} top={-120} left={-80} color="rgba(129,140,248,0.35)" delay={0} />
        <Aurora size={200} top={-40} left={220} color="rgba(236,72,153,0.22)" delay={900} />
        <Aurora size={160} top={60} left={80} color="rgba(45,212,191,0.18)" delay={1800} />
        {/* faint console grid */}
        {[0.25, 0.5, 0.75].map((p) => (
          <View key={p} pointerEvents="none" style={[a.gridLine, { left: `${p * 100}%` }]} />
        ))}
        <View style={a.heroInner}>
          <View style={a.heroTop}>
            {back ? (
              <Tap onPress={() => (router.canGoBack() ? router.back() : router.replace('/admin'))} style={a.iconBtn}>
                <Ionicons name="arrow-back" size={19} color="#fff" />
              </Tap>
            ) : (
              <View style={a.logo}>
                <Ionicons name="shield-checkmark" size={18} color="#fff" />
              </View>
            )}
            <Text style={a.kicker}>ADMIN CONSOLE</Text>
            <View style={{ flex: 1 }} />
            <MeChip />
          </View>
          <Animated.View entering={FadeInDown.duration(400)} style={a.head}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={a.title}>{title}</Text>
              {subtitle ? <Text style={a.subtitle}>{subtitle}</Text> : null}
            </View>
            {right}
          </Animated.View>
        </View>
      </LinearGradient>
      <View style={a.page}>{children}</View>
    </ScrollView>
  );
}

export function AdminSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[a.search, focus && { borderColor: ADMIN.accent }]}>
      <Ionicons name="search" size={18} color={focus ? ADMIN.accent : colors.faint} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        style={a.searchInput}
        autoCorrect={false}
        autoCapitalize="none"
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
      />
      {value ? (
        <Tap onPress={() => onChange('')} haptics={false}>
          <Ionicons name="close-circle" size={18} color={colors.faint} />
        </Tap>
      ) : null}
    </View>
  );
}

export function StatCard({ icon, label, value, sub, tint = ADMIN.accent, index = 0 }: { icon: IconName; label: string; value: string; sub?: string; tint?: string; index?: number }) {
  return (
    <Animated.View entering={FadeInDown.delay(index * 60).duration(450).springify().damping(16)} style={a.stat}>
      <Ionicons name={icon} size={76} color={tint + '12'} style={a.statWatermark} />
      <LinearGradient colors={[tint, tint + 'CC']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={a.statIcon}>
        <Ionicons name={icon} size={17} color="#fff" />
      </LinearGradient>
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
      <View style={[a.statBar, { backgroundColor: tint }]} />
    </Animated.View>
  );
}

export function Panel({ title, right, children, style }: { title?: string; right?: React.ReactNode; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.delay(120).duration(450)} style={[a.panel, style]}>
      {(title || right) && (
        <View style={a.panelHead}>
          {title ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
              <View style={a.panelDot} />
              <Text style={[type.heading, { fontSize: 15.5 }]} numberOfLines={1}>
                {title}
              </Text>
            </View>
          ) : (
            <View />
          )}
          {right}
        </View>
      )}
      {children}
    </Animated.View>
  );
}

export function ListRow({ children, onPress, last }: { children: React.ReactNode; onPress?: () => void; last?: boolean }) {
  return (
    <Tap onPress={onPress} disabled={!onPress} haptics={false} style={[a.row, !last && a.rowLine]}>
      {children}
      {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.faint} /> : null}
    </Tap>
  );
}

export function Pill({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'good' | 'bad' | 'warn' | 'info' }) {
  const c = {
    neutral: { bg: '#F1F5F9', fg: colors.inkSoft },
    good: { bg: colors.openSoft, fg: '#15803D' },
    bad: { bg: colors.closedSoft, fg: '#B91C1C' },
    warn: { bg: colors.warnSoft, fg: '#B45309' },
    info: { bg: '#E0E7FF', fg: '#4338CA' },
  }[tone];
  return (
    <View style={[a.pill, { backgroundColor: c.bg }]}>
      <View style={[a.pillDot, { backgroundColor: c.fg }]} />
      <Text style={[a.pillText, { color: c.fg }]}>{text}</Text>
    </View>
  );
}

export function Loading() {
  return <ActivityIndicator style={{ marginVertical: 40 }} color={ADMIN.accent} />;
}

/** One bar that grows up from the baseline when the chart appears. */
function Bar({ h, on, delay }: { h: number; on: boolean; delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) }));
  }, [v, delay]);
  const st = useAnimatedStyle(() => ({ height: h * v.value }));
  return (
    <Animated.View style={[a.bar, st]}>
      <LinearGradient colors={on ? ['#818CF8', ADMIN.accentDark] : ['#C7D2FE', '#818CF8']} style={{ flex: 1 }} />
    </Animated.View>
  );
}

/**
 * Single-series bar chart (one hue, so no legend — the title names it).
 * Bars grow in on load; tap/hover a bar to read its value; today and the peak day are labelled.
 */
export function BarChart({ data, format = (n) => String(n), height = 160 }: { data: { label: string; value: number }[]; format?: (n: number) => string; height?: number }) {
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
            return (
              <Tap key={d.label} onPress={() => setActive(i)} onHoverIn={() => setActive(i)} haptics={false} style={a.barSlot}>
                {(i === peak || i === last) && d.value > 0 && <Text style={a.barLabel}>{format(d.value)}</Text>}
                <Bar h={h} on={i === shown} delay={i * 35} />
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

const card = { boxShadow: '0 6px 22px rgba(30,27,75,0.07)' } as const;

export const a = themed(() =>
  StyleSheet.create({
    hero: { width: '100%', paddingBottom: 54, overflow: 'hidden', alignItems: 'center' },
    heroInner: { width: '100%', maxWidth: 1100, paddingHorizontal: 18, gap: 18 },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    gridLine: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.05)' },
    logo: { width: 36, height: 36, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
    iconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
    kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.6, color: '#C7D2FE' },
    me: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4, paddingRight: 12, paddingVertical: 4, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', maxWidth: 190 },
    meAvatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    meInitials: { color: '#fff', fontSize: 12, fontWeight: '900' },
    meName: { color: '#fff', fontSize: 12.5, fontWeight: '800' },
    meRole: { color: '#A5B4FC', fontSize: 10.5, fontWeight: '700' },
    head: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
    title: { color: '#fff', fontSize: 28, fontWeight: '800', letterSpacing: -0.7 },
    subtitle: { color: 'rgba(224,231,255,0.8)', fontSize: 13 },
    page: { width: '100%', maxWidth: 1100, paddingHorizontal: 16, gap: 16, marginTop: -34 },
    search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1.5, borderColor: 'transparent', ...card },
    searchInput: { flex: 1, fontSize: 15, color: colors.ink },
    stat: { flexGrow: 1, flexBasis: 150, backgroundColor: colors.card, borderRadius: 18, padding: 14, paddingBottom: 16, gap: 2, overflow: 'hidden', ...card },
    statWatermark: { position: 'absolute', right: -12, bottom: -14 },
    statIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
    statValue: { fontSize: 23, fontWeight: '900', color: colors.ink, letterSpacing: -0.5 },
    statLabel: { fontSize: 12, fontWeight: '700', color: colors.muted },
    statSub: { fontSize: 11, color: colors.faint, fontWeight: '600' },
    statBar: { position: 'absolute', left: 14, bottom: 0, width: 28, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
    panel: { backgroundColor: colors.card, borderRadius: 20, padding: 16, gap: 12, ...card },
    panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    panelDot: { width: 4, height: 16, borderRadius: 2, backgroundColor: ADMIN.accent },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    rowLine: { borderBottomWidth: 1, borderBottomColor: '#EEF0F5' },
    pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, alignSelf: 'flex-start' },
    pillDot: { width: 5, height: 5, borderRadius: 3 },
    pillText: { fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
    chartRead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    chartValue: { fontSize: 26, fontWeight: '900', color: colors.ink },
    chart: { position: 'relative', justifyContent: 'flex-end' },
    grid: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#E5E7F0' },
    bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, flex: 1 },
    barSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
    bar: { width: '72%', maxWidth: 26, borderTopLeftRadius: 6, borderTopRightRadius: 6, overflow: 'hidden' },
    barLabel: { fontSize: 10, fontWeight: '800', color: colors.inkSoft, marginBottom: 3 },
    baseline: { height: 1, backgroundColor: '#CBD5E1' },
    axis: { flexDirection: 'row', justifyContent: 'space-between' },
    axisText: { fontSize: 11, color: colors.muted },
  }),
);
