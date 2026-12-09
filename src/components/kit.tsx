/**
 * Shop-owner UI kit: restrained, professional components.
 * Motion is short and subtle (opacity / small scale), never bouncy.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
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
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { extraCategory, isBuiltin, type BuiltinCategory } from '@/lib/categories';
import type { CategoryId } from '@/lib/types';
import { colors, themed } from '@/lib/theme';
import { haptic, type IconName } from './ui';

type McIcon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
export const CATEGORY_ICON: Record<BuiltinCategory, McIcon> = {
  grocery: 'basket-outline',
  vegetables: 'carrot',
  fruits: 'fruit-cherries',
  fish: 'fish',
  meat: 'food-drumstick-outline',
  dairy: 'cow',
  tea: 'tea-outline',
  bakery: 'baguette',
  sweets: 'cupcake',
  pharmacy: 'pill',
  general: 'storefront-outline',
};

/** Icon for any category: built-in, admin-added (its chosen icon) or "other". */
export function categoryIcon(id: CategoryId): McIcon {
  if (isBuiltin(id)) return CATEGORY_ICON[id];
  const icon = extraCategory(id)?.icon;
  return (icon && icon in MaterialCommunityIcons.glyphMap ? icon : 'storefront-outline') as McIcon;
}

export const elevation = Platform.select({
  ios: { shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  android: { elevation: 2 },
  default: { boxShadow: '0 4px 16px rgba(15,23,42,0.06)' },
}) as ViewStyle;

export const type = themed(() => StyleSheet.create({
  display: { fontSize: 30, fontWeight: '800', color: colors.ink, letterSpacing: -0.6 },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink, letterSpacing: -0.3 },
  heading: { fontSize: 17, fontWeight: '700', color: colors.ink, letterSpacing: -0.2 },
  body: { fontSize: 15, color: colors.inkSoft, lineHeight: 21 },
  small: { fontSize: 13, color: colors.muted },
  label: { fontSize: 12.5, fontWeight: '700', color: colors.inkSoft, letterSpacing: 0.1 },
  overline: { fontSize: 12, fontWeight: '700', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
}));

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable with a quiet press state (slight scale + dim). */
export function Tap({
  style,
  children,
  onPress,
  haptics = true,
  ...rest
}: PressableProps & { style?: StyleProp<ViewStyle>; children?: React.ReactNode; haptics?: boolean }) {
  const p = useSharedValue(0);
  const a = useAnimatedStyle(() => ({ opacity: 1 - p.value * 0.12, transform: [{ scale: 1 - p.value * 0.015 }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        p.set(withTiming(1, { duration: 90 }));
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        p.set(withTiming(0, { duration: 160 }));
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptics) haptic();
        onPress?.(e);
      }}
      style={[style, a]}
    >
      {children}
    </AnimatedPressable>
  );
}

type BtnVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

export function Btn({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
  size = 'lg',
}: {
  title: string;
  onPress?: () => void;
  variant?: BtnVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: 'lg' | 'md' | 'sm';
}) {
  const v = BTN[variant];
  const h = size === 'lg' ? 54 : size === 'md' ? 46 : 38;
  return (
    <Tap
      onPress={disabled || loading ? undefined : onPress}
      haptics={!disabled}
      style={[
        k.btn,
        { height: h, backgroundColor: v.bg, borderColor: v.border, opacity: disabled ? 0.45 : 1 },
        size === 'sm' && { paddingHorizontal: 14, borderRadius: 10 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={size === 'sm' ? 16 : 19} color={v.fg} />}
          <Text style={[k.btnText, { color: v.fg }, size === 'sm' && { fontSize: 13.5 }, size === 'md' && { fontSize: 14.5 }]} numberOfLines={1}>
            {title}
          </Text>
        </>
      )}
    </Tap>
  );
}

const BTN = themed<Record<BtnVariant, { bg: string; fg: string; border: string }>>(() => ({
  primary: { bg: colors.brand, fg: '#fff', border: colors.brand },
  secondary: { bg: colors.brandSoft, fg: colors.brandDark, border: colors.brandSoft },
  outline: { bg: colors.card, fg: colors.ink, border: colors.line },
  ghost: { bg: 'transparent', fg: colors.brand, border: 'transparent' },
  danger: { bg: colors.card, fg: colors.closed, border: '#F5C2C2' },
}));

export function TextField({
  label,
  hint,
  error,
  prefix,
  icon,
  secure,
  right,
  containerStyle,
  accent,
  ...input
}: TextInputProps & {
  /** Focus colour (defaults to the app theme colour). */
  accent?: string;
  label?: string;
  hint?: string;
  error?: string | null;
  prefix?: string;
  icon?: IconName;
  secure?: boolean;
  right?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const f = useSharedValue(0);
  useEffect(() => {
    f.value = withTiming(focused ? 1 : 0, { duration: 150 });
  }, [focused, f]);
  const box = useAnimatedStyle(() => ({
    borderColor: error ? colors.closed : interpolateColor(f.value, [0, 1], [colors.line, accent ?? colors.brand]),
  }));
  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      {label ? <Text style={type.label}>{label}</Text> : null}
      <Animated.View style={[k.field, input.multiline && { minHeight: 84, alignItems: 'flex-start', paddingTop: 4 }, box]}>
        {icon && <Ionicons name={icon} size={18} color={focused ? (accent ?? colors.brand) : colors.faint} style={input.multiline ? { marginTop: 12 } : undefined} />}
        {prefix ? <Text style={k.prefix}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={colors.faint}
          secureTextEntry={secure ? hidden : undefined}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[k.input, input.multiline && { textAlignVertical: 'top' }, input.style as StyleProp<TextStyle>]}
        />
        {secure && (
          <Pressable onPress={() => setHidden(!hidden)} hitSlop={10}>
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.muted} />
          </Pressable>
        )}
        {right}
      </Animated.View>
      {error ? <Text style={k.error}>{error}</Text> : hint ? <Text style={k.hint}>{hint}</Text> : null}
    </View>
  );
}

/** iOS-style switch with smooth colour + knob animation. */
export function Toggle({
  value,
  onChange,
  size = 'md',
  onColor = colors.open,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  size?: 'md' | 'lg';
  onColor?: string;
}) {
  const W = size === 'lg' ? 68 : 48;
  const H = size === 'lg' ? 38 : 28;
  const K = H - 6;
  const x = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    x.value = withTiming(value ? 1 : 0, { duration: 200 });
  }, [value, x]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(x.value, [0, 1], ['#CBD5E1', onColor]) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * (W - K - 6) }] }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => {
        haptic('medium');
        onChange(!value);
      }}
      hitSlop={8}
    >
      <Animated.View style={[{ width: W, height: H, borderRadius: H / 2, padding: 3 }, track]}>
        <Animated.View style={[{ width: K, height: K, borderRadius: K / 2, backgroundColor: '#fff' }, k.knobShadow, knob]} />
      </Animated.View>
    </Pressable>
  );
}

export function CategoryBadge({ category, size = 44, color = colors.brand, bg = colors.brandSoft }: { category: CategoryId; size?: number; color?: string; bg?: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name={categoryIcon(category)} size={size * 0.52} color={color} />
    </View>
  );
}

/** Product photo with a tidy fallback when there is none. */
export function Thumb({
  uri,
  size = 64,
  radius = 14,
  category = 'general',
  style,
}: {
  uri?: string | null;
  size?: number | '100%';
  radius?: number;
  category?: CategoryId;
  style?: StyleProp<ViewStyle>;
}) {
  const dim = typeof size === 'number' ? { width: size, height: size } : { width: '100%' as const, aspectRatio: 1 };
  if (!uri) {
    return (
      <View style={[dim, { borderRadius: radius, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' }, style]}>
        <MaterialCommunityIcons name={categoryIcon(category)} size={typeof size === 'number' ? size * 0.42 : 40} color={colors.faint} />
      </View>
    );
  }
  return (
    <View style={[dim, { borderRadius: radius, overflow: 'hidden', backgroundColor: colors.chip }, style]}>
      <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" />
    </View>
  );
}

export function FilterChip({ label, active, onPress, count }: { label: string; active?: boolean; onPress?: () => void; count?: number }) {
  return (
    <Tap onPress={onPress} style={[k.chip, active && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
      <Text style={[k.chipText, active && { color: '#fff' }]}>{label}</Text>
      {count !== undefined && (
        <View style={[k.chipCount, active && { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
          <Text style={[k.chipCountText, active && { color: '#fff' }]}>{count}</Text>
        </View>
      )}
    </Tap>
  );
}

export function Banner({ tone = 'info', text, icon }: { tone?: 'info' | 'error' | 'success' | 'warn'; text: string; icon?: IconName }) {
  const c = {
    info: { bg: '#EFF6FF', fg: '#1D4ED8', i: 'information-circle' as IconName },
    error: { bg: colors.closedSoft, fg: '#B91C1C', i: 'alert-circle' as IconName },
    success: { bg: colors.openSoft, fg: '#15803D', i: 'checkmark-circle' as IconName },
    warn: { bg: colors.warnSoft, fg: '#B45309', i: 'warning' as IconName },
  }[tone];
  return (
    <View style={[k.banner, { backgroundColor: c.bg }]}>
      <Ionicons name={icon ?? c.i} size={18} color={c.fg} />
      <Text style={[k.bannerText, { color: c.fg }]}>{text}</Text>
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <View style={k.empty}>
      <View style={k.emptyIcon}>
        <Ionicons name={icon} size={30} color={colors.brand} />
      </View>
      <Text style={[type.heading, { textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={[type.small, { textAlign: 'center', lineHeight: 19 }]}>{body}</Text> : null}
      {action}
    </View>
  );
}

export function IconBtn({ icon, onPress, tint = colors.ink, bg = colors.card, size = 40, bordered = true }: { icon: IconName; onPress?: () => void; tint?: string; bg?: string; size?: number; bordered?: boolean }) {
  return (
    <Tap onPress={onPress} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }, bordered && { borderWidth: 1, borderColor: colors.line }]}>
      <Ionicons name={icon} size={size * 0.48} color={tint} />
    </Tap>
  );
}

export function Section({ title, action, children, style }: { title?: string; action?: React.ReactNode; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 10 }, style]}>
      {(title || action) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {title ? <Text style={type.heading}>{title}</Text> : <View />}
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

export const k = themed(() => StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 20,
  },
  btnText: { fontSize: 15, fontWeight: '700', letterSpacing: -0.1, flexShrink: 1 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    borderWidth: 1.25,
    borderRadius: 14,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
  },
  prefix: { fontSize: 15, fontWeight: '600', color: colors.inkSoft },
  input: { flex: 1, fontSize: 15, color: colors.ink, paddingVertical: 12 },
  error: { fontSize: 13, color: colors.closed, fontWeight: '500' },
  hint: { fontSize: 12, color: colors.muted },
  knobShadow: Platform.select({
    ios: { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
    android: { elevation: 2 },
    default: { boxShadow: '0 1px 3px rgba(0,0,0,0.2)' },
  }) as ViewStyle,
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.inkSoft },
  chipCount: { backgroundColor: colors.chip, borderRadius: 9, paddingHorizontal: 6, minWidth: 20, alignItems: 'center' },
  chipCountText: { fontSize: 12, fontWeight: '700', color: colors.inkSoft },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
  bannerText: { flex: 1, fontSize: 14, fontWeight: '500', lineHeight: 19 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 28 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
}));

/** Refresh button whose icon spins while data is loading (web has no pull-to-refresh). */
export function RefreshButton({
  onPress,
  tint = colors.ink,
  bg = colors.card,
  size = 40,
}: {
  /** Return the refetch promise(s); the icon spins until they finish. */
  onPress: () => unknown;
  tint?: string;
  bg?: string;
  size?: number;
}) {
  const [spinning, setBusy] = useState(false); // spins only after a tap, never for background updates
  const r = useSharedValue(0);
  useEffect(() => {
    if (spinning) r.value = withRepeat(withTiming(r.value + 360, { duration: 800, easing: Easing.linear }), -1);
    else r.value = withTiming(Math.ceil(r.value / 360) * 360, { duration: 300 });
  }, [spinning, r]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Tap
      onPress={async () => {
        if (spinning) return;
        setBusy(true);
        try {
          await Promise.resolve(onPress());
        } finally {
          setBusy(false);
        }
      }}
      style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line }]}>
      <Animated.View style={st}>
        <Ionicons name="refresh" size={size * 0.48} color={tint} />
      </Animated.View>
    </Tap>
  );
}

/** Shimmering placeholder block shown while content loads. */
export function Skeleton({ width = '100%', height = 16, radius = 8, style }: { width?: number | `${number}%`; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [p]);
  const st = useAnimatedStyle(() => ({ opacity: 0.45 + p.value * 0.4 }));
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: '#E2E8F0' }, st, style]} />;
}

/** A card-shaped loading placeholder for lists. */
export function SkeletonCard() {
  return (
    <View style={{ flexDirection: 'row', gap: 14, padding: 12, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line }}>
      <Skeleton width={72} height={72} radius={16} />
      <View style={{ flex: 1, gap: 8, justifyContent: 'center' }}>
        <Skeleton width="70%" height={16} />
        <Skeleton width="50%" height={12} />
        <Skeleton width="35%" height={20} radius={10} />
      </View>
    </View>
  );
}
