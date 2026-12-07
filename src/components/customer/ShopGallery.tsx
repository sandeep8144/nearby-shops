import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { CATEGORY_ICON } from '@/components/kit';
import type { CategoryId } from '@/lib/types';

/**
 * Top of the shop page: the shop photo, then the owner's photo. Swipe sideways or wait — it
 * slides on its own. Without a shop photo the first slide is a warm gradient with the shop's
 * category icon (never a product picture, so the header always means "this shop").
 */
export function ShopGallery({
  height,
  shopPhoto,
  ownerPhoto,
  ownerName,
  ownerLabel,
  category,
}: {
  height: number;
  shopPhoto?: string | null;
  ownerPhoto?: string | null;
  ownerName?: string | null;
  ownerLabel: string;
  category: CategoryId;
}) {
  const { width } = useWindowDimensions();
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [idx, setIdx] = useState(0);
  const slides = ownerPhoto ? 2 : 1;

  useEffect(() => {
    if (slides < 2) return;
    const id = setInterval(() => {
      setIdx((i) => {
        const next = (i + 1) % slides;
        ref.current?.scrollTo({ x: next * width, animated: true });
        return next;
      });
    }, 4000);
    return () => clearInterval(id);
  }, [slides, width]);

  return (
    <View style={{ height }}>
      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIdx(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        <View style={{ width, height }}>
          {shopPhoto ? (
            <Image source={{ uri: shopPhoto }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          ) : (
            <LinearGradient colors={['#F59E0B', '#EA580C']} style={[StyleSheet.absoluteFill, s.center]}>
              <MaterialCommunityIcons name={CATEGORY_ICON[category]} size={96} color="rgba(255,255,255,0.35)" />
            </LinearGradient>
          )}
          <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent', 'rgba(0,0,0,0.25)']} style={StyleSheet.absoluteFill} />
        </View>
        {ownerPhoto && (
          <View style={{ width, height }}>
            <Image source={{ uri: ownerPhoto }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
            <LinearGradient colors={['rgba(0,0,0,0.3)', 'transparent', 'rgba(0,0,0,0.55)']} style={StyleSheet.absoluteFill} />
            <View style={[s.ownerChip, { bottom: 56 }]}>
              <Ionicons name="person-circle" size={18} color="#1A1A1A" />
              <Text style={s.ownerChipText} numberOfLines={1}>
                {ownerLabel}
                {ownerName ? ` · ${ownerName}` : ''}
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
      {slides > 1 && (
        <View style={s.dots} pointerEvents="none">
          {Array.from({ length: slides }, (_, i) => (
            <View key={i} style={[s.dot, i === idx && s.dotOn]} />
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  ownerChip: { position: 'absolute', left: 16, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFE14D', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, maxWidth: '80%' },
  ownerChipText: { fontSize: 13, fontWeight: '900', color: '#1A1A1A' },
  dots: { position: 'absolute', bottom: 46, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotOn: { width: 20, backgroundColor: '#FFFFFF' },
});
