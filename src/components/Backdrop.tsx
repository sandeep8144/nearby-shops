import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

/**
 * Living backgrounds: a rich gradient, big soft glows that drift slowly, and faint shop doodles
 * (baskets, fruit, fish, cups…) that float and sway. Everything runs on the UI thread and ignores
 * touches, so it never gets in the way of the content above it.
 */

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const DOODLES: IconName[] = [
  'basket-outline',
  'carrot',
  'fruit-cherries',
  'fish',
  'cupcake',
  'baguette',
  'tea-outline',
  'shopping-outline',
  'tag-outline',
  'fruit-watermelon',
  'bottle-soda-outline',
  'egg-outline',
  'food-apple-outline',
  'leaf',
];

const VARIANTS = {
  yellow: { colors: ['#F6AA1C', '#F9BC3A', '#FBC94F', '#F7B634'] as const, glow: 'rgba(255,236,160,0.22)', doodle: 'rgba(120,70,0,0.13)' },
  green: { colors: ['#0A6B33', '#0D7D3C', '#12924A'] as const, glow: 'rgba(160,240,180,0.22)', doodle: 'rgba(255,255,255,0.12)' },
  paper: { colors: ['#F2FBEF', '#E6F6E2', '#F2FBEF'] as const, glow: 'rgba(190,240,200,0.5)', doodle: 'rgba(11,93,46,0.07)' },
  mint: { colors: ['#DFF6CF', '#C8EDB0'] as const, glow: 'rgba(255,255,255,0.25)', doodle: 'rgba(11,93,46,0.10)' },
};

// Fixed pseudo-random layout so the pattern looks hand-placed and never jumps between renders.
function rand(i: number) {
  const x = Math.sin(i * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function Backdrop({ variant, count = 16, glows = true }: { variant: keyof typeof VARIANTS; count?: number; glows?: boolean }) {
  const v = VARIANTS[variant];
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      <LinearGradient colors={v.colors} style={StyleSheet.absoluteFill} />
      {glows && (
        <>
          <Glow color={v.glow} size={320} top="-8%" left="-30%" dx={60} dy={40} duration={9000} />
          <Glow color={v.glow} size={260} top="38%" left="55%" dx={-70} dy={50} duration={11000} />
          <Glow color={v.glow} size={300} top="75%" left="-20%" dx={80} dy={-40} duration={13000} />
        </>
      )}
      {Array.from({ length: count }, (_, i) => (
        <Doodle
          key={i}
          name={DOODLES[i % DOODLES.length]}
          color={v.doodle}
          size={22 + Math.round(rand(i) * 22)}
          top={`${(i / count) * 96 + rand(i + 7) * 4}%`}
          left={`${(i % 2 === 0 ? 2 : 50) + rand(i + 3) * 40}%`}
          delay={Math.round(rand(i + 11) * 2000)}
          duration={2800 + Math.round(rand(i + 5) * 2400)}
        />
      ))}
    </View>
  );
}

type Pct = `${number}%`;

function Glow({ color, size, top, left, dx, dy, duration }: { color: string; size: number; top: Pct; left: Pct; dx: number; dy: number; duration: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [t, duration]);
  const a = useAnimatedStyle(() => ({
    transform: [{ translateX: dx * t.value }, { translateY: dy * t.value }, { scale: 1 + 0.12 * t.value }],
  }));
  return <Animated.View style={[{ position: 'absolute', top, left, width: size, height: size, borderRadius: size / 2, backgroundColor: color }, a]} />;
}

function Doodle({ name, color, size, top, left, delay, duration }: { name: IconName; color: string; size: number; top: Pct; left: Pct; delay: number; duration: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true)));
  }, [t, delay, duration]);
  const a = useAnimatedStyle(() => ({
    transform: [{ translateY: -14 * t.value }, { rotate: `${-12 + 24 * t.value}deg` }],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', top, left }, a]}>
      <MaterialCommunityIcons name={name} size={size} color={color} />
    </Animated.View>
  );
}

/** Gentle heartbeat for badges, lightning bolts and live dots. */
export function Pulse({ children, scale = 1.12, duration = 900, style }: { children: React.ReactNode; scale?: number; duration?: number; style?: object }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [t, duration]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: 1 + (scale - 1) * t.value }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** A quick wiggle every few seconds, to draw the eye without being noisy. */
export function Wiggle({ children, every = 2600, style }: { children: React.ReactNode; every?: number; style?: object }) {
  const r = useSharedValue(0);
  useEffect(() => {
    const step = (to: number) => withTiming(to, { duration: 90 });
    r.set(withRepeat(withSequence(withDelay(every, step(-14)), step(12), step(-8), step(6), step(0)), -1, false));
  }, [r, every]);
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** Live "on air" dot: a solid dot with a ring that keeps expanding and fading. */
export function LiveDot({ color, size = 10 }: { color: string; size?: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1, false));
  }, [t]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - t.value), transform: [{ scale: 1 + 1.6 * t.value }] }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color }, ring]} />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
    </View>
  );
}
