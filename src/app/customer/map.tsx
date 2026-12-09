import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, useWindowDimensions, View, type ListViewToken } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { elevation, Empty, IconBtn, Tap, Thumb } from '@/components/kit';
import { OpenPill } from '@/components/shared';
import { ShopMap } from '@/components/ShopMap';
import { categoryLabel } from '@/lib/categories';
import type { NearbyShop } from '@/lib/api/types';
import { formatDistance, walkMinutes } from '@/lib/geo';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import { useCustomerSearch } from '@/lib/useCustomerSearch';
import { VoiceButton } from '@/components/VoiceButton';
import { hintList } from '@/lib/hints';

export default function MapScreen() {
  const { t, lang } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const sr = useCustomerSearch();
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ latitude: number; longitude: number } | null>(null);
  const listRef = useRef<FlatList<NearbyShop>>(null);
  const cardW = Math.min(width - 48, 360);

  // Highlight the marker of the card currently in view.
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems[0]?.item as NearbyShop | undefined;
    if (first) setSelected(first.id);
  }, []);

  const center = focus ?? sr.location;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="dark" />
      <ShopMap
        center={center}
        zoomDelta={sr.radius > 1000 ? 0.06 : 0.022}
        shops={sr.shops}
        selectedId={selected}
        radius={sr.radius}
        showRadius
        onShopPress={(shop) => {
          setSelected(shop.id);
          const i = sr.shops.findIndex((x) => x.id === shop.id);
          if (i >= 0) listRef.current?.scrollToIndex({ index: i, animated: true });
        }}
      />

      {/* Top controls */}
      <View style={[s.top, { top: insets.top + 10 }]}>
        <View style={[s.search, elevation]}>
          <Ionicons name="search" size={18} color={colors.brand} />
          <TextInput value={sr.query} onChangeText={sr.setQuery} placeholder={`${t('searchPh')} — ${hintList(lang)}`} placeholderTextColor={colors.faint} style={s.input} autoCorrect={false} />
          {sr.query ? (
            <Tap onPress={() => sr.setQuery('')} haptics={false}>
              <Ionicons name="close-circle" size={18} color={colors.faint} />
            </Tap>
          ) : null}
          <VoiceButton onText={sr.setQuery} size={32} />
        </View>
        <View style={s.chips}>
          <View style={[s.badge, elevation]}>
            <Text style={s.badgeText}>
              {t('shopsCount', { n: sr.shops.length })} · <Text style={{ color: colors.open }}>{t('openCount', { n: sr.openCount })}</Text>
            </Text>
          </View>
          <Tap onPress={() => sr.setOpenOnly(!sr.openOnly)} style={[s.badge, elevation, sr.openOnly && { backgroundColor: colors.open }]}>
            <Text style={[s.badgeText, sr.openOnly && { color: '#fff' }]}>{t('openNow')}</Text>
          </Tap>
          <View style={{ flex: 1 }} />
          <IconBtn
            icon="locate"
            tint={colors.brand}
            onPress={async () => {
              setFocus(null);
              await sr.refreshLocation();
            }}
          />
        </View>
      </View>

      {/* Shop cards */}
      <View style={[s.carousel, { bottom: 12 }]}>
        {sr.located && sr.shops.length === 0 && !sr.nearby.isPending ? (
          <View style={[s.card, elevation, { width: width - 32, alignSelf: 'center' }]}>
            <Empty icon="storefront-outline" title={sr.searching ? t('noResultsFor', { q: sr.searching }) : t('noShopsTitle', { km: sr.radius / 1000 })} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={sr.shops}
            horizontal
            keyExtractor={(x) => x.id}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + 12}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
            onViewableItemsChanged={onViewable}
            viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
            onScrollToIndexFailed={() => {}}
            renderItem={({ item, index }) => (
              <Animated.View entering={FadeInDown.delay(Math.min(index, 4) * 50).duration(250)}>
                <Tap
                  onPress={() => router.push({ pathname: '/shop/[id]', params: { id: item.id, q: sr.searching } })}
                  onLongPress={() => setFocus({ latitude: item.latitude, longitude: item.longitude })}
                  style={[s.card, elevation, { width: cardW }, selected === item.id && s.cardOn]}
                  haptics={false}
                >
                  <Thumb uri={item.photo_url} category={item.category} size={64} radius={14} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={s.name} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={s.meta} numberOfLines={1}>
                      {categoryLabel(item.category, t, lang, item.category_request)} · {formatDistance(item.distance_m)} · {t('minWalk', { n: walkMinutes(item.distance_m) })}
                    </Text>
                    <OpenPill open={item.is_open} size="sm" />
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                </Tap>
              </Animated.View>
            )}
          />
        )}
      </View>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  top: { position: 'absolute', left: 16, right: 16, gap: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.card },
  input: { flex: 1, fontSize: 15, color: colors.ink },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: colors.card, justifyContent: 'center' },
  badgeText: { fontSize: 13, fontWeight: '700', color: colors.ink },
  carousel: { position: 'absolute', left: 0, right: 0 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1.5, borderColor: 'transparent' },
  cardOn: { borderColor: colors.brand },
  name: { fontSize: 16, fontWeight: '800', color: colors.ink },
  meta: { fontSize: 12, color: colors.muted },
}));
