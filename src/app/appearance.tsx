import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '@/components/kit';
import { haptic } from '@/components/ui';
import { useApp } from '@/lib/store';
import { ACCENTS, BACKGROUNDS, colors, hsl, hueOf, paletteFor, type ThemeChoice } from '@/lib/theme';
import { useTheme } from '@/lib/themeContext';

const HUES = ['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF', '#FF0000'] as const;
const SHADES: [number, number][] = [
  [80, 30],
  [75, 38],
  [70, 44],
  [80, 50],
  [55, 36],
  [35, 32],
];

/** Lets shop owners and customers pick any accent colour and background for the whole app. */
export default function Appearance() {
  const { t } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, setTheme } = useTheme();
  const [choice, setChoice] = useState<ThemeChoice>(theme);
  const isCustom = !ACCENTS.some((a) => a.id === choice.accent);
  const [hue, setHue] = useState(() => (isCustom ? hueOf(choice.accent) : 200));
  const p = useMemo(() => paletteFor(choice), [choice]);
  const changed = choice.accent !== theme.accent || choice.bg !== theme.bg;

  const pick = (c: Partial<ThemeChoice>) => {
    haptic();
    setChoice((x) => ({ ...x, ...c }));
  };

  const apply = (e: GestureResponderEvent) => {
    haptic('success');
    const { pageX, pageY } = e.nativeEvent;
    setTheme(choice, { x: pageX, y: pageY });
    // After the splash covers the screen and the app is rebuilt, land on the person's home screen.
    setTimeout(() => router.replace('/'), 700);
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 120, paddingHorizontal: 18, gap: 22 }} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <Tap onPress={() => router.back()} style={[s.back, { borderColor: p.line }]}>
            <Ionicons name="close" size={20} color={colors.ink} />
          </Tap>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{t('appearance')}</Text>
            <Text style={s.sub}>{t('appearanceSub')}</Text>
          </View>
        </View>

        <Preview choice={choice} />

        {/* Preset colours */}
        <Animated.View entering={FadeInDown.delay(80).duration(350)} style={{ gap: 12 }}>
          <Text style={s.overline}>{t('themeColour')}</Text>
          <View style={s.grid}>
            {ACCENTS.map((a) => (
              <Swatch key={a.id} colors={[a.color, a.partner]} label={a.name} active={choice.accent === a.id} onPress={() => pick({ accent: a.id })} />
            ))}
          </View>
        </Animated.View>

        {/* Any colour */}
        <Animated.View entering={FadeInDown.delay(140).duration(350)} style={[s.card, { borderColor: p.line }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <MaterialCommunityIcons name="palette-outline" size={20} color={p.brand} />
            <View style={{ flex: 1 }}>
              <Text style={s.cardTitle}>{t('anyColour')}</Text>
              <Text style={s.hint}>{t('anyColourHint')}</Text>
            </View>
            {isCustom && <View style={[s.customDot, { backgroundColor: choice.accent }]} />}
          </View>
          <HueSlider
            hue={hue}
            onChange={(h) => {
              setHue(h);
              setChoice((x) => ({ ...x, accent: hsl(h, 75, 42) }));
            }}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SHADES.map(([sat, light]) => {
              const c = hsl(hue, sat, light);
              return <Swatch key={c} colors={[c, hsl((hue + 25) % 360, sat, Math.min(light + 12, 60))]} active={choice.accent === c} onPress={() => pick({ accent: c })} small />;
            })}
          </View>
        </Animated.View>

        {/* Background */}
        <Animated.View entering={FadeInDown.delay(200).duration(350)} style={{ gap: 12 }}>
          <Text style={s.overline}>{t('background')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 8 }}>
            {BACKGROUNDS.map((b) => {
              const bp = paletteFor({ accent: choice.accent, bg: b.id });
              const active = choice.bg === b.id;
              return (
                <Tap key={b.id} onPress={() => pick({ bg: b.id })} style={{ alignItems: 'center', gap: 6 }}>
                  <View style={[s.bgTile, { backgroundColor: bp.bg, borderColor: active ? p.brand : bp.line, borderWidth: active ? 2.5 : 1 }]}>
                    <View style={[s.bgBar, { backgroundColor: p.brand }]} />
                    <View style={[s.bgCard, { borderColor: bp.line }]} />
                    <View style={[s.bgCard, { width: '60%', borderColor: bp.line }]} />
                    {active && (
                      <Animated.View entering={FadeIn} style={[s.bgCheck, { backgroundColor: p.brand }]}>
                        <Ionicons name="checkmark" size={12} color="#fff" />
                      </Animated.View>
                    )}
                  </View>
                  <Text style={[s.bgName, active && { color: p.brand }]}>{b.name}</Text>
                </Tap>
              );
            })}
          </ScrollView>
        </Animated.View>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: insets.bottom + 14, backgroundColor: p.bg, borderTopColor: p.line }]}>
        <Pressable onPress={changed ? apply : undefined} style={{ opacity: changed ? 1 : 0.5 }}>
          <LinearGradient colors={[p.brand, p.brandDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.apply}>
            <MaterialCommunityIcons name="format-paint" size={20} color="#fff" />
            <Text style={s.applyText}>{t('applyTheme')}</Text>
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

function Swatch({ colors: c, label, active, onPress, small }: { colors: [string, string]; label?: string; active: boolean; onPress: () => void; small?: boolean }) {
  const v = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    v.value = withSpring(active ? 1 : 0, { damping: 14, stiffness: 220 });
  }, [active, v]);
  const ring = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.8 + v.value * 0.2 }] }));
  const dot = useAnimatedStyle(() => ({ transform: [{ scale: 1 - v.value * 0.14 }] }));
  const size = small ? 40 : 50;
  return (
    <Tap onPress={onPress} style={{ alignItems: 'center', gap: 6, width: small ? undefined : 64 }} haptics={false}>
      <View style={{ width: size + 8, height: size + 8, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: (size + 8) / 2, borderWidth: 2.5, borderColor: c[0] }, ring]} />
        <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, dot]}>
          <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            {active && <Ionicons name="checkmark" size={small ? 16 : 20} color="#fff" />}
          </LinearGradient>
        </Animated.View>
      </View>
      {label ? (
        <Text style={[s.swatchLabel, active && { color: c[0] }]} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </Tap>
  );
}

/** Rainbow bar with a draggable knob (0–360°). */
function HueSlider({ hue, onChange }: { hue: number; onChange: (h: number) => void }) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const box = useRef({ x: 0, w: 1 });
  const measure = () => ref.current?.measureInWindow((x, _y, w) => (box.current = { x, w: Math.max(w, 1) }));
  const set = (e: GestureResponderEvent) => {
    const r = Math.max(0, Math.min(1, (e.nativeEvent.pageX - box.current.x) / box.current.w));
    onChange(Math.round(r * 360) % 360);
  };
  const [w, setW] = useState(1);
  return (
    <View
      ref={ref}
      onLayout={(e) => {
        setW(e.nativeEvent.layout.width);
        measure();
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        measure();
        set(e);
      }}
      onResponderMove={set}
      style={{ height: 36, justifyContent: 'center' }}
    >
      <LinearGradient colors={HUES} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 14, borderRadius: 7 }} />
      <View pointerEvents="none" style={[s.knob, { left: (hue / 360) * w - 14, backgroundColor: hsl(hue, 90, 50) }]} />
    </View>
  );
}

/** A miniature of the app painted with the chosen colours. */
function Preview({ choice }: { choice: ThemeChoice }) {
  const { t } = useApp();
  const p = paletteFor(choice);
  return (
    <Animated.View entering={FadeInDown.duration(350)} style={[s.preview, { backgroundColor: p.bg, borderColor: p.line }]}>
      <LinearGradient colors={p.ownerHero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.pvHero}>
        <View style={s.pvGlow} />
        <Text style={s.pvOver}>{t('preview')}</Text>
        <Text style={s.pvTitle}>{t('appName')}</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
          {['cat_grocery', 'cat_fruits', 'cat_bakery'].map((k) => (
            <View key={k} style={s.pvPill}>
              <Text style={s.pvPillText}>{t(k as 'cat_grocery')}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>
      <View style={{ padding: 12, gap: 10 }}>
        <View style={[s.pvRow, { borderColor: p.line }]}>
          <View style={[s.pvIcon, { backgroundColor: p.brandSoft }]}>
            <Ionicons name="bag-handle" size={16} color={p.brand} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={[s.pvLine, { width: '70%', backgroundColor: colors.inkSoft }]} />
            <View style={[s.pvLine, { width: '40%', backgroundColor: p.line }]} />
          </View>
          <Text style={{ color: p.brand, fontWeight: '800', fontSize: 13 }}>₹240</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={[s.pvBtn, { backgroundColor: p.brand, flex: 1 }]}>
            <Text style={s.pvBtnText}>{t('sampleButton')}</Text>
          </View>
          <View style={[s.pvBtn, { backgroundColor: p.brandSoft, paddingHorizontal: 14 }]}>
            <Ionicons name="heart" size={14} color={p.brand} />
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink, letterSpacing: -0.5 },
  sub: { fontSize: 13, color: colors.muted },
  overline: { fontSize: 12, fontWeight: '700', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, columnGap: 2, justifyContent: 'space-between' },
  swatchLabel: { fontSize: 11, fontWeight: '700', color: colors.muted },
  card: { backgroundColor: '#fff', borderRadius: 20, borderWidth: 1, padding: 16, gap: 14 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  hint: { fontSize: 12, color: colors.muted },
  customDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#fff' },
  knob: { position: 'absolute', width: 28, height: 28, borderRadius: 14, borderWidth: 4, borderColor: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,0.3)' },
  bgTile: { width: 76, height: 96, borderRadius: 16, padding: 8, gap: 6, overflow: 'hidden' },
  bgBar: { height: 18, borderRadius: 6 },
  bgCard: { height: 14, borderRadius: 5, backgroundColor: '#fff', borderWidth: 1 },
  bgCheck: { position: 'absolute', right: 6, bottom: 6, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  bgName: { fontSize: 12, fontWeight: '700', color: colors.muted },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, borderTopWidth: 1 },
  apply: { height: 54, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  applyText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  preview: { borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  pvHero: { padding: 16, paddingBottom: 18, overflow: 'hidden' },
  pvGlow: { position: 'absolute', right: -40, top: -50, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.12)' },
  pvOver: { color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  pvTitle: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 2 },
  pvPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.18)' },
  pvPillText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  pvRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, padding: 10 },
  pvIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  pvLine: { height: 7, borderRadius: 4 },
  pvBtn: { height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pvBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});
