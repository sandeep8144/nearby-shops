import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type Offer, offerBadge } from '@/lib/offers';
import { useApp } from '@/lib/store';

/** Bright offer badge used on product cards (owner and customer). */
export function OfferBadge({ offer, small }: { offer: Offer; small?: boolean }) {
  const { t } = useApp();
  return (
    <View style={[s.badge, small && s.badgeSmall]}>
      <Ionicons name="flash" size={small ? 10 : 12} color="#fff" />
      <Text style={[s.badgeText, small && { fontSize: 10 }]} numberOfLines={1}>
        {offerBadge(offer, t)}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, backgroundColor: '#7C3AED' },
  badgeSmall: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '900', letterSpacing: 0.3 },
});
