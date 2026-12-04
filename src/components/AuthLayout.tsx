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

import { colors } from '@/lib/theme';
import { Tap, type } from './kit';

export const AUTH_THEMES = {
  owner: { colors: ['#0D8A6A', '#075E48', '#053D30'] as const, icon: 'storefront' as const },
  customer: { colors: ['#F97316', '#E8590C', '#BE123C'] as const, icon: 'shopping' as const },
  admin: { colors: ['#334155', '#1E293B', '#0F172A'] as const, icon: 'shield-account' as const },
};

/** Slow drifting glow behind the hero. */
function Glow({ size, top, left, delay }: { size: number; top: number; left: number; delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 5000, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [v, delay]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: v.value * 14 }, { translateX: v.value * -10 }, { scale: 1 + v.value * 0.06 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top, left, width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(255,255,255,0.08)' }, st]} />;
}

/** Floating icon badge in the hero. */
function Badge({ icon }: { icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'] }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [v]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * v.value }] }));
  return (
    <Animated.View style={[s.badge, st]}>
      <MaterialCommunityIcons name={icon} size={26} color="#fff" />
    </Animated.View>
  );
}

/**
 * Sign-in / registration layout: coloured animated hero on top, form on a rounded sheet,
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
  theme: keyof typeof AUTH_THEMES;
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
  const th = AUTH_THEMES[theme];
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
        <LinearGradient colors={th.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, { paddingTop: insets.top + 10 }]}>
          <Glow size={220} top={-70} left={-60} delay={0} />
          <Glow size={160} top={30} left={250} delay={800} />
          <Glow size={90} top={150} left={140} delay={1600} />
          <View style={s.heroTop}>
            {showBack ? (
              <Tap onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} style={s.back}>
                <Ionicons name="arrow-back" size={20} color="#fff" />
              </Tap>
            ) : (
              <View style={{ width: 40 }} />
            )}
            <View style={{ flex: 1 }}>{top}</View>
          </View>
          <Animated.View entering={FadeIn.duration(500)} style={s.heroBody}>
            <Badge icon={th.icon} />
            <View style={{ flex: 1, gap: 4 }}>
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
      {footer ? <View style={[s.footer, { paddingBottom: insets.bottom + 14 }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

/** "Already have an account? Sign in" style link row. */
export function AuthLink({ text, onPress, color = colors.brand }: { text: string; onPress: () => void; color?: string }) {
  return (
    <Tap onPress={onPress} style={{ alignItems: 'center', paddingVertical: 8 }} haptics={false}>
      <Text style={[type.body, { color, fontWeight: '700' }]}>{text}</Text>
    </Tap>
  );
}

const s = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 36, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 40 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  heroBody: { marginTop: 14, gap: 14, flexDirection: 'row', alignItems: 'center' },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 0,
  },
  title: { color: '#fff', fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 19 },
  sheet: { flexGrow: 1, marginTop: -22, backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingTop: 20, gap: 14 },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 6, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.bg },
});
