import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { colors } from '@/lib/theme';

const AWNING = 22;
const STRIPES = 9;
const GOODS: React.ComponentProps<typeof MaterialCommunityIcons>['name'][] = ['basket', 'fruit-watermelon', 'bottle-soda-classic', 'baguette', 'carrot', 'cupcake'];

/**
 * A little storefront: striped awning, lit shelves and a rolling shutter that comes down when
 * the shop closes and rolls up when it opens, with a glowing OPEN sign.
 */
export function ShopFront({ open, label }: { open: boolean; label: string }) {
  const [h, setH] = useState(0);
  const shut = useSharedValue(open ? 0 : 1);
  const glow = useSharedValue(0);

  useEffect(() => {
    shut.value = withTiming(open ? 0 : 1, { duration: 950, easing: Easing.inOut(Easing.cubic) });
  }, [open, shut]);
  useEffect(() => {
    glow.value = withRepeat(withSequence(withTiming(1, { duration: 1200 }), withTiming(0.55, { duration: 1200 })), -1, true);
  }, [glow]);

  const body = Math.max(h - AWNING, 0);
  const shutter = useAnimatedStyle(() => ({ height: shut.value * body }));
  const lights = useAnimatedStyle(() => ({ opacity: interpolate(shut.value, [0, 1], [1, 0.15]) }));
  const sign = useAnimatedStyle(() => ({ opacity: open ? glow.value : 0.9, transform: [{ rotate: `${interpolate(shut.value, [0, 1], [-3, 3])}deg` }] }));

  return (
    <View style={s.front} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      {/* Lit interior with shelves of goods */}
      <Animated.View style={[s.inside, lights]}>
        <View style={s.shelfRow}>
          {GOODS.map((g) => (
            <MaterialCommunityIcons key={g} name={g} size={18} color="#FDE68A" />
          ))}
        </View>
        <View style={s.shelf} />
        <View style={s.shelfRow}>
          {GOODS.slice().reverse().map((g) => (
            <MaterialCommunityIcons key={g} name={g} size={16} color="#FCD34D" />
          ))}
        </View>
        <View style={s.shelf} />
      </Animated.View>

      {/* Rolling shutter */}
      <Animated.View style={[s.shutter, shutter]}>
        {Array.from({ length: 18 }).map((_, i) => (
          <View key={i} style={s.slat} />
        ))}
        <View style={s.handle} />
      </Animated.View>

      {/* Awning */}
      <View style={s.awning}>
        {Array.from({ length: STRIPES }).map((_, i) => (
          <View key={i} style={[s.stripe, { backgroundColor: i % 2 ? '#fff' : colors.brand }]}>
            <View style={[s.scallop, { backgroundColor: i % 2 ? '#fff' : colors.brand }]} />
          </View>
        ))}
      </View>

      {/* Hanging sign */}
      <Animated.View style={[s.sign, { backgroundColor: open ? '#16A34A' : '#DC2626' }, sign]}>
        <Text style={s.signText}>{label}</Text>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  front: { height: 112, borderRadius: 14, overflow: 'hidden', backgroundColor: '#1F2937', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  awning: { position: 'absolute', top: 0, left: 0, right: 0, height: AWNING, flexDirection: 'row' },
  stripe: { flex: 1, height: AWNING - 6 },
  scallop: { position: 'absolute', bottom: -6, left: 0, right: 0, height: 12, borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  inside: { position: 'absolute', top: AWNING, left: 0, right: 0, bottom: 0, paddingTop: 12, paddingHorizontal: 10, gap: 3, backgroundColor: '#78350F' },
  shelfRow: { flexDirection: 'row', justifyContent: 'space-around' },
  shelf: { height: 3, borderRadius: 2, backgroundColor: '#451A03', marginBottom: 6 },
  shutter: { position: 'absolute', top: AWNING - 4, left: 0, right: 0, backgroundColor: '#94A3B8', overflow: 'hidden', justifyContent: 'flex-end' },
  slat: { height: 6, borderBottomWidth: 1, borderBottomColor: '#64748B', backgroundColor: '#A8B4C4' },
  handle: { position: 'absolute', bottom: 4, alignSelf: 'center', width: 26, height: 4, borderRadius: 2, backgroundColor: '#334155' },
  sign: { position: 'absolute', right: 10, top: AWNING + 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1.5, borderColor: '#fff' },
  signText: { color: '#fff', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
});
