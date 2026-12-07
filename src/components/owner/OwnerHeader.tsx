import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop } from '@/components/Backdrop';

/**
 * The shop owner's deep-green signboard header with floating shop doodles, shared by the owner
 * screens so they all match the dashboard. Put buttons in `right` and anything else (search,
 * filters) in `children`.
 */
export function OwnerHeader({ title, subtitle, right, children }: { title: string; subtitle?: string; right?: React.ReactNode; children?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.wrap, { paddingTop: insets.top + 12 }]}>
      <Backdrop variant="green" count={6} />
      <Animated.View entering={FadeIn.duration(300)} style={s.row}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.title} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={s.sub} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </Animated.View>
      {children}
    </View>
  );
}

/** Light green page with faint doodles, the background behind owner screens. */
export function OwnerPage({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#EEF8EB' }}>
      <Backdrop variant="paper" count={18} glows={false} />
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 18, paddingBottom: 18, gap: 14, overflow: 'hidden', borderBottomLeftRadius: 26, borderBottomRightRadius: 26, backgroundColor: '#0B7A3B' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', letterSpacing: -0.6, textShadowColor: 'rgba(0,0,0,0.25)', textShadowOffset: { width: 1, height: 2 }, textShadowRadius: 0 },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '700' },
});
