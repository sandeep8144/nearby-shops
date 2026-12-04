import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActiveOrdersStrip } from '@/components/customer/ActiveOrdersStrip';
import { ShopListCard } from '@/components/customer/ShopListCard';
import { Banner, Btn, CATEGORY_ICON, Empty, IconBtn, RefreshButton, SkeletonCard, Tap, type } from '@/components/kit';
import { LanguageSheet } from '@/components/LanguageSheet';
import { VoiceButton } from '@/components/VoiceButton';
import { CATEGORIES } from '@/lib/catalog';
import { searchHints } from '@/lib/hints';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import { useCustomerSearch } from '@/lib/useCustomerSearch';

export default function Explore() {
  const { t, lang, locationLabel } = useApp();
  const hints = searchHints(lang); // rotating examples in the chosen language
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const sr = useCustomerSearch();
  const [hint, setHint] = useState(0);
  const [langSheet, setLangSheet] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setHint((h) => h + 1), 2400);
    return () => clearInterval(id);
  }, []);

  const km = sr.radius / 1000;
  const loading = sr.located && sr.nearby.isPending;

  const header = (
    <View style={{ gap: 16, paddingBottom: 14 }}>
      {/* Location + language */}
      <View style={s.top}>
        <Tap onPress={() => sr.refreshLocation()} style={s.loc} haptics={false}>
          <View style={s.locIcon}>
            {sr.locationStatus === 'loading' ? <ActivityIndicator size="small" color={colors.brand} /> : <Ionicons name="navigate" size={16} color={colors.brand} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={type.small}>{t('shopsNear')}</Text>
            <Text style={s.locText} numberOfLines={1}>
              {sr.locationStatus === 'loading' ? t('locating') : locationLabel || t('yourLocation')}
            </Text>
          </View>
        </Tap>
        <RefreshButton
          spinning={sr.nearby.isFetching}
          onPress={async () => {
            await sr.refreshLocation();
            sr.nearby.refetch();
          }}
        />
        <IconBtn icon="globe-outline" onPress={() => setLangSheet(true)} />
      </View>

      <ActiveOrdersStrip />

      {/* Search */}
      <View style={s.search}>
        <Ionicons name="search" size={20} color={colors.brand} />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {!sr.query && (
            <Animated.Text key={hint} entering={FadeIn.duration(300)} exiting={FadeOut.duration(200)} style={s.hint} pointerEvents="none" numberOfLines={1}>
              {t('searchPh')} — “{hints[hint % hints.length]}”
            </Animated.Text>
          )}
          <TextInput value={sr.query} onChangeText={sr.setQuery} style={s.input} returnKeyType="search" autoCorrect={false} />
        </View>
        {sr.query ? (
          <Tap onPress={() => sr.setQuery('')} haptics={false}>
            <Ionicons name="close-circle" size={20} color={colors.faint} />
          </Tap>
        ) : null}
        <VoiceButton onText={sr.setQuery} />
      </View>

      {/* Categories */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }} style={{ marginHorizontal: -18 }}>
        <CatChip label={t('all')} active={sr.category === 'all'} onPress={() => sr.setCategory('all')} />
        {CATEGORIES.map((c) => (
          <CatChip
            key={c.id}
            label={t(`cat_${c.id}`)}
            icon={CATEGORY_ICON[c.id]}
            active={sr.category === c.id}
            onPress={() => sr.setCategory(sr.category === c.id ? 'all' : c.id)}
          />
        ))}
      </ScrollView>

      {sr.locationStatus === 'denied' && (
        <View style={{ gap: 10 }}>
          <Banner tone="warn" text={t('turnOnLocation')} icon="location-outline" />
          <Btn title={t('allowLocation')} icon="locate" variant="secondary" size="md" onPress={() => sr.refreshLocation()} />
        </View>
      )}

      {sr.located && (
        <View style={s.summary}>
          <Text style={type.heading}>
            {t('withinKm', { km })} <Text style={s.summaryMuted}>· {t('shopsCount', { n: sr.shops.length })} · </Text>
            <Text style={{ color: colors.open }}>{t('openCount', { n: sr.openCount })}</Text>
          </Text>
          <Tap onPress={() => sr.setOpenOnly(!sr.openOnly)} style={[s.openOnly, sr.openOnly && s.openOnlyOn]}>
            <View style={[s.openDot, sr.openOnly && { backgroundColor: '#fff' }]} />
            <Text style={[s.openOnlyText, sr.openOnly && { color: '#fff' }]}>{t('openNow')}</Text>
          </Tap>
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8 }}>
      <StatusBar style="dark" />
      <FlatList
        data={sr.shops}
        keyExtractor={(x) => x.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 24 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={sr.nearby.isRefetching}
            onRefresh={async () => {
              await sr.refreshLocation();
              sr.nearby.refetch();
            }}
            tintColor={colors.brand}
          />
        }
        renderItem={({ item }) => (
          <ShopListCard shop={item} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: item.id, q: sr.searching } })} />
        )}
        ListEmptyComponent={
          loading ? (
            <View style={{ gap: 12 }}>
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </View>
          ) : sr.nearby.isError ? (
            <Empty icon="cloud-offline-outline" title={t('networkError')} action={<Btn title={t('retry')} size="md" onPress={() => sr.nearby.refetch()} />} />
          ) : sr.located ? (
            <Empty
              icon={sr.searching ? 'search-outline' : 'storefront-outline'}
              title={sr.searching ? t('noResultsFor', { q: sr.searching }) : t('noShopsTitle', { km })}
              body={sr.searching ? t('noShopsSub') : t('noShopsBody')}
              action={
                sr.radius < 5000 ? (
                  <Btn
                    title={t('searchWider', { km: sr.radius < 3000 ? 3 : 5 })}
                    icon="expand-outline"
                    variant="secondary"
                    size="md"
                    onPress={() => sr.setRadius(sr.radius < 3000 ? 3000 : 5000)}
                    style={{ marginTop: 6 }}
                  />
                ) : undefined
              }
            />
          ) : undefined
        }
      />
      <LanguageSheet visible={langSheet} onClose={() => setLangSheet(false)} accent={colors.brand} />
    </View>
  );
}

function CatChip({ label, icon, active, onPress }: { label: string; icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name']; active?: boolean; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={[s.cat, active && s.catOn]}>
      {icon && <MaterialCommunityIcons name={icon} size={16} color={active ? '#fff' : colors.brand} />}
      <Text style={[s.catText, active && { color: '#fff' }]}>{label}</Text>
    </Tap>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  loc: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  locIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  locText: { fontSize: 16, fontWeight: '800', color: colors.ink, letterSpacing: -0.2 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 54,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1.25,
    borderColor: colors.line,
  },
  hint: { position: 'absolute', fontSize: 16, color: colors.faint },
  input: { fontSize: 16, color: colors.ink, height: 52 },
  cat: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  catOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  catText: { fontSize: 14, fontWeight: '600', color: colors.inkSoft },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4 },
  summaryMuted: { color: colors.muted, fontWeight: '600', fontSize: 14 },
  openOnly: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: colors.openSoft },
  openOnlyOn: { backgroundColor: colors.open },
  openDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.open },
  openOnlyText: { fontSize: 13, fontWeight: '700', color: '#15803D' },
});
