import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Tap, Thumb } from '@/components/kit';
import { RatingBadge } from '@/components/Rating';
import { OpenPill } from '@/components/shared';
import type { NearbyShop } from '@/lib/api/types';
import { localName, money, packLabel } from '@/lib/format';
import { formatDistance, walkMinutes } from '@/lib/geo';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';

export function ShopListCard({ shop, onPress, compact }: { shop: NearbyShop; onPress: (q?: string) => void; compact?: boolean }) {
  const { t, lang } = useApp();
  return (
    <Animated.View entering={FadeIn.duration(220)}>
      <Tap onPress={() => onPress()} style={[s.card, !shop.is_open && s.closed]} haptics={false}>
        <View style={s.top}>
          <Thumb uri={shop.photo_url} category={shop.category} size={compact ? 56 : 72} radius={16} style={!shop.is_open && { opacity: 0.6 }} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[s.name, { flexShrink: 1 }]} numberOfLines={1}>
                {shop.name}
              </Text>
              <RatingBadge value={shop.rating_avg} count={shop.rating_count} />
            </View>
            <Text style={s.meta} numberOfLines={1}>
              {t(`cat_${shop.category}`)} · {formatDistance(shop.distance_m)} · {t('minWalk', { n: walkMinutes(shop.distance_m) })}
            </Text>
            <View style={s.row}>
              <OpenPill open={shop.is_open} size="sm" />
              <Text style={s.count}>{t('items', { n: shop.product_count })}</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </View>

        {shop.matches.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.matches}>
            {shop.matches.map((m) => (
              <View key={m.id} style={s.match}>
                <Thumb uri={m.image_url} category={shop.category} size={36} radius={8} />
                <View style={{ maxWidth: 130 }}>
                  <Text style={s.matchName} numberOfLines={1}>
                    {localName(m.names, lang, m.catalog_key ?? undefined, m.primary_lang)}
                  </Text>
                  <Text style={s.matchPrice}>
                    {money(m.price)} / {packLabel(m.unit_qty, m.unit, t)}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </Tap>
    </Animated.View>
  );
}

const s = themed(() => StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 12 },
  closed: { backgroundColor: '#FAFAFA' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  name: { fontSize: 16, fontWeight: '800', color: colors.ink, letterSpacing: -0.2 },
  meta: { fontSize: 13, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
  count: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  matches: { gap: 8 },
  match: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.brandSoft, borderRadius: 12, padding: 6, paddingRight: 12 },
  matchName: { fontSize: 13, fontWeight: '700', color: colors.ink },
  matchPrice: { fontSize: 12, fontWeight: '700', color: colors.brandDark },
}));
