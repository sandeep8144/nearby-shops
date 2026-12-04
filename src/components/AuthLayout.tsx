import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, gradients, themed } from '@/lib/theme';
import { Tap, type } from './kit';

type AuthTheme = 'owner' | 'customer' | 'admin';
type MciName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Hero colours and icon for each sign-in area (follows the chosen app theme). */
export function authTheme(theme: AuthTheme): { colors: readonly [string, string, ...string[]]; icon: MciName } {
  if (theme === 'owner') return { colors: gradients.ownerHero, icon: 'storefront' };
  if (theme === 'customer') return { colors: gradients.customerHero, icon: 'shopping' };
  return { colors: ['#334155', '#1E293B', '#0F172A'], icon: 'shield-account' };
}

/** Soft blob of light drifting slowly behind the hero, like light through a shop window. */
function Glow({ size, top, left, delay, dx = -14, dy = 16 }: { size: number; top: number; left: number; delay: number; dx?: number; dy?: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [v, delay]);
  const st = useAnimatedStyle(() => ({
    opacity: 0.6 + v.value * 0.4,
    transform: [{ translateY: v.value * dy }, { translateX: v.value * dx }, { scale: 1 + v.value * 0.08 }],
  }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top, left, width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(255,255,255,0.10)' }, st]} />;
}

/** Floating icon badge in the hero. */
function Badge({ icon }: { icon: MciName }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [v]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * v.value }, { rotate: `${-4 + v.value * 8}deg` }] }));
  return (
    <Animated.View style={[s.badge, st]}>
      <MaterialCommunityIcons name={icon} size={24} color="#fff" />
    </Animated.View>
  );
}

/**
 * Sign-in / registration layout: compact animated hero on top, form on a rounded sheet,
 * primary actions pinned at the bottom.
 */
export function AuthLayout({
  theme,
  title,
  subtitle,
  top,
  children,
  footer,
  onBack,
  showBack = true,
}: {
  theme: AuthTheme;
  title: string;
  subtitle?: string;
  top?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onBack?: () => void;
  showBack?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const th = authTheme(theme);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
        <LinearGradient colors={th.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, { paddingTop: insets.top + 10 }]}>
          <Glow size={220} top={-80} left={-70} delay={0} />
          <Glow size={170} top={10} left={240} delay={700} dx={12} />
          <Glow size={90} top={120} left={150} delay={1400} dy={-12} />
          <MaterialCommunityIcons name={th.icon} size={150} color="rgba(255,255,255,0.06)" style={s.watermark} />
          <View style={s.heroTop}>
            {showBack ? (
              <Tap onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} style={s.back}>
                <Ionicons name="arrow-back" size={19} color="#fff" />
              </Tap>
            ) : (
              <View style={{ width: 38 }} />
            )}
            <View style={{ flex: 1 }}>{top}</View>
          </View>
          <Animated.View entering={FadeIn.duration(500)} style={s.heroBody}>
            <Badge icon={th.icon} />
            <View style={{ flex: 1, gap: 3 }}>
              <Animated.Text entering={FadeInUp.delay(80).duration(450)} style={s.title}>
                {title}
              </Animated.Text>
              {subtitle ? (
                <Animated.Text entering={FadeInUp.delay(160).duration(450)} style={s.subtitle}>
                  {subtitle}
                </Animated.Text>
              ) : null}
            </View>
          </Animated.View>
        </LinearGradient>
        <Animated.View entering={FadeInDown.delay(120).duration(450)} style={s.sheet}>
          {children}
        </Animated.View>
      </ScrollView>
      {footer ? <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

/** "Already have an account? Sign in" style link row. */
export function AuthLink({ text, onPress, color = colors.brand }: { text: string; onPress: () => void; color?: string }) {
  return (
    <Tap onPress={onPress} style={{ alignItems: 'center', paddingVertical: 8 }} haptics={false}>
      <Text style={[type.small, { color, fontWeight: '700', textAlign: 'center' }]}>{text}</Text>
    </Tap>
  );
}

const s = themed(() => StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 34, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -24, bottom: -36 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 38 },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  heroBody: { marginTop: 14, gap: 14, flexDirection: 'row', alignItems: 'center' },
  badge: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#fff', fontSize: 21, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { color: 'rgba(255,255,255,0.86)', fontSize: 13, lineHeight: 18 },
  sheet: { flexGrow: 1, marginTop: -22, backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingTop: 20, gap: 14 },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 4, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.bg },
}));
