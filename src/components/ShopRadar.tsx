import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { distanceMeters, NEARBY_RADIUS_M } from '@/lib/geo';
import { colors, themed } from '@/lib/theme';
import { CATEGORY_ICON } from './kit';
import type { ShopMapProps } from './ShopMap.types';

/**
 * Map without Google Maps: places shops by their real distance and bearing from you.
 * Used on web (react-native-maps has no web support) and on Android builds made
 * without a Google Maps API key.
 */
export function ShopRadar({ center, shops = [], selectedId, radius = NEARBY_RADIUS_M, onShopPress, pin, style }: ShopMapProps) {
  const range = radius * 1.35;
  const r = (radius / range) * 100;
  return (
    <View style={[StyleSheet.absoluteFill, w.bg, style]}>
      <View style={w.stage}>
        {[1, 0.66, 0.33].map((k) => (
          <View key={k} style={[w.ring, { width: `${k * 100}%`, height: `${k * 100}%` }]} />
        ))}
        <View style={[w.radius, { width: `${r}%`, height: `${r}%` }]} />
        <View style={w.me} />
        {shops.map((s) => {
          const d = distanceMeters(center, s);
          const dx = (s.longitude - center.longitude) * Math.cos((center.latitude * Math.PI) / 180);
          const dy = s.latitude - center.latitude;
          const len = Math.hypot(dx, dy) || 1;
          const k = Math.min(d / range, 0.95) * 50;
          const tint = s.is_open ? colors.open : colors.closed;
          const selected = s.id === selectedId;
          return (
            <Pressable
              key={s.id}
              onPress={() => onShopPress?.(s)}
              style={[
                w.marker,
                { left: `${50 + (dx / len) * k}%`, top: `${50 - (dy / len) * k}%`, borderColor: tint },
                selected && { backgroundColor: tint, transform: [{ translateX: -17 }, { translateY: -17 }, { scale: 1.2 }] },
              ]}
            >
              <MaterialCommunityIcons name={CATEGORY_ICON[s.category]} size={16} color={selected ? '#fff' : tint} />
            </Pressable>
          );
        })}
        {pin && (
          <View style={[w.marker, { left: '50%', top: '50%', borderColor: colors.brand }]}>
            <MaterialCommunityIcons name="map-marker" size={18} color={colors.brand} />
          </View>
        )}
      </View>
    </View>
  );
}

const w = themed(() => StyleSheet.create({
  bg: { backgroundColor: '#EEF2F0', alignItems: 'center', justifyContent: 'center' },
  stage: { width: '92%', aspectRatio: 1, maxWidth: 560, maxHeight: '92%', alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 1, borderColor: '#D3DDD8' },
  radius: { position: 'absolute', borderRadius: 999, borderWidth: 1.5, borderColor: 'rgba(11,122,94,0.6)', backgroundColor: 'rgba(11,122,94,0.06)' },
  me: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#2563EB', borderWidth: 3, borderColor: '#fff' },
  marker: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2.5,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ translateX: -17 }, { translateY: -17 }],
  },
}));
