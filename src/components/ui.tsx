import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { colors, gradients, radius, shadow, themed } from '@/lib/theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function haptic(kind: 'light' | 'medium' | 'success' | 'warning' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else if (kind === 'warning') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable that springs down on touch and gives a light haptic tap. */
export function Pressy({
  style,
  children,
  onPress,
  scaleTo = 0.96,
  noHaptic,
  ...rest
}: PressableProps & { style?: StyleProp<ViewStyle>; scaleTo?: number; noHaptic?: boolean; children?: React.ReactNode }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        s.set(withSpring(scaleTo, { damping: 15, stiffness: 400 }));
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withSpring(1, { damping: 12, stiffness: 300 }));
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (!noHaptic) haptic();
        onPress?.(e);
      }}
      style={[style, a]}
    >
      {children}
    </AnimatedPressable>
  );
}

export function GradientButton({
  title,
  onPress,
  icon,
  colors: c = gradients.customer,
  loading,
  disabled,
  style,
  small,
}: {
  title: string;
  onPress?: () => void;
  icon?: IconName;
  colors?: readonly [string, string, ...string[]];
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  return (
    <Pressy onPress={disabled || loading ? undefined : onPress} style={[{ opacity: disabled ? 0.5 : 1 }, style]}>
      <LinearGradient
        colors={c}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.gbtn, small && styles.gbtnSmall, shadow]}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            {icon && <Ionicons name={icon} size={small ? 16 : 20} color="#fff" />}
            <Text style={[styles.gbtnText, small && { fontSize: 14 }]}>{title}</Text>
          </>
        )}
      </LinearGradient>
    </Pressy>
  );
}

export function GhostButton({
  title,
  onPress,
  icon,
  color = colors.ink,
  style,
}: {
  title: string;
  onPress?: () => void;
  icon?: IconName;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressy onPress={onPress} style={[styles.ghost, { borderColor: color + '33' }, style]}>
      {icon && <Ionicons name={icon} size={18} color={color} />}
      <Text style={[styles.ghostText, { color }]}>{title}</Text>
    </Pressy>
  );
}

export function Field({
  label,
  icon,
  accent = colors.primary,
  error,
  right,
  ...input
}: TextInputProps & { label: string; icon?: IconName; accent?: string; error?: boolean; right?: React.ReactNode }) {
  const [focused, setFocused] = useState(false);
  const f = useSharedValue(0);
  useEffect(() => {
    f.value = withTiming(focused ? 1 : 0, { duration: 180 });
  }, [focused, f]);
  const border = useAnimatedStyle(() => ({
    borderColor: error ? colors.closed : interpolateColor(f.value, [0, 1], [colors.line, accent]),
    transform: [{ scale: 1 + f.value * 0.01 }],
  }));
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <Animated.View style={[styles.field, border]}>
        {icon && <Ionicons name={icon} size={19} color={focused ? accent : colors.muted} />}
        <TextInput
          placeholderTextColor={colors.muted}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[styles.input, input.style]}
        />
        {right}
      </Animated.View>
    </View>
  );
}

/** Small dot that radiates while a shop is open. */
export function PulseDot({ on, size = 10 }: { on: boolean; size?: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = on ? withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1, false) : 0;
  }, [on, p]);
  const ring = useAnimatedStyle(() => ({
    opacity: on ? 0.6 * (1 - p.value) : 0,
    transform: [{ scale: 1 + p.value * 1.8 }],
  }));
  const c = on ? colors.open : colors.closed;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: c }, ring]} />
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: c }} />
    </View>
  );
}

export function StatusPill({ open, label }: { open: boolean; label: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: open ? colors.openSoft : colors.closedSoft }]}>
      <PulseDot on={open} size={8} />
      <Text style={[styles.pillText, { color: open ? colors.open : colors.closed }]}>{label}</Text>
    </View>
  );
}

export function Chip({
  label,
  emoji,
  active,
  onPress,
  accent = colors.primary,
}: {
  label: string;
  emoji?: string;
  active?: boolean;
  onPress?: () => void;
  accent?: string;
}) {
  return (
    <Pressy
      onPress={onPress}
      style={[
        styles.chip,
        active ? { backgroundColor: accent, borderColor: accent } : { backgroundColor: colors.card, borderColor: colors.line },
      ]}
    >
      {emoji ? <Text style={{ fontSize: 15 }}>{emoji}</Text> : null}
      <Text style={[styles.chipText, { color: active ? '#fff' : colors.inkSoft }]}>{label}</Text>
    </Pressy>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, shadow, style]}>{children}</View>;
}

export function EmptyState({ emoji, title, subtitle }: { emoji: string; title: string; subtitle?: string }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withRepeat(withTiming(-10, { duration: 1300, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [y]);
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={styles.empty}>
      <Animated.Text style={[{ fontSize: 64 }, float]}>{emoji}</Animated.Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
    </View>
  );
}

export function SectionTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {right}
    </View>
  );
}

export function IconCircle({
  icon,
  onPress,
  color = colors.ink,
  bg = 'rgba(255,255,255,0.9)',
  size = 42,
  badge,
}: {
  icon: IconName;
  onPress?: () => void;
  color?: string;
  bg?: string;
  size?: number;
  badge?: number;
}) {
  return (
    <Pressy onPress={onPress} style={[styles.iconCircle, { width: size, height: size, backgroundColor: bg }]}>
      <Ionicons name={icon} size={size * 0.48} color={color} />
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Pressy>
  );
}

export const styles = themed(() => StyleSheet.create({
  gbtn: {
    height: 56,
    borderRadius: radius.lg,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  gbtnSmall: { height: 42, borderRadius: radius.md, paddingHorizontal: 16 },
  gbtnText: { color: '#fff', fontSize: 17, fontWeight: '700', letterSpacing: 0.2 },
  ghost: {
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', color: colors.inkSoft, marginLeft: 4 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    minHeight: 54,
  },
  input: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: 12 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  pillText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  chipText: { fontSize: 14, fontWeight: '700' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16 },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 32, gap: 8 },
  emptyTitle: { fontSize: 19, fontWeight: '800', color: colors.ink, textAlign: 'center', marginTop: 8 },
  emptySub: { fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 20 },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: colors.ink },
  iconCircle: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.closed,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
}));
