import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActiveOrdersStrip } from '@/components/customer/ActiveOrdersStrip';
import { Backdrop } from '@/components/Backdrop';
import { CategoryTiles, DealsBanner, dealsFrom, PosterTitle, PromoCarousel } from '@/components/customer/ExploreDeals';
import { ShopListCard } from '@/components/customer/ShopListCard';
import { RequiredPhotoCard } from '@/components/RequiredPhotoCard';
import { Banner, Btn, categoryIcon, Empty, IconBtn, RefreshButton, SkeletonCard, Tap } from '@/components/kit';
import { LanguageSheet } from '@/components/LanguageSheet';
import { VoiceButton } from '@/components/VoiceButton';
import { CATEGORIES } from '@/lib/catalog';
import { categoryLabel, useExtraCategories } from '@/lib/categories';
import { searchHints } from '@/lib/hints';
import { useAuth } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { colors, skinFor, themed } from '@/lib/theme';
import { useCustomerSearch } from '@/lib/useCustomerSearch';

export default function Explore() {
  const { t, lang, locationLabel } = useApp();
  const extraCats = useExtraCategories();
  // Built-in categories, then the ones the admin added (e.g. Tailor).
  const cats = [...CATEGORIES.map((c) => c.id), ...extraCats.map((c) => c.key)].map((id) => ({ id, label: categoryLabel(id, t, lang) }));
  const { customer, setCustomerPhoto } = useAuth();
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

  const skin = skinFor('customer');
  const deals = dealsFrom(sr.shops, 20);
  const slides = dealsFrom(sr.shops, 8);
  const home = !sr.searching && !sr.offersOnly; // the full sale-poster home, not a filtered list
  const openShop = (id: string) => router.push({ pathname: '/shop/[id]', params: { id } });

  const header = (
    <View style={{ gap: 14, paddingBottom: 14 }}>
      {/* Rich colour header: location, search and category tabs */}
      <View style={[s.hero, { paddingTop: insets.top + 10 }]}>
        <View style={s.top}>
          <Tap onPress={() => sr.refreshLocation()} style={{ flex: 1 }} haptics={false}>
            <Text style={[s.kicker, { color: skin.onTop }]}>{t('shopsNear')}</Text>
            <Text style={[s.big, { color: skin.onTop }]} numberOfLines={1}>
              {sr.located ? t('shopsCount', { n: sr.shops.length }) : t('locating')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {sr.locationStatus === 'loading' ? (
                <ActivityIndicator size="small" color={skin.onTop} />
              ) : (
                <Ionicons name="location" size={15} color={skin.onTop} />
              )}
              <Text style={[s.locText, { color: skin.onTop }]} numberOfLines={1}>
                {sr.locationStatus === 'loading' ? t('locating') : locationLabel || t('yourLocation')}
              </Text>
              <Ionicons name="caret-down" size={13} color={skin.onTop} />
            </View>
          </Tap>
          <RefreshButton
            bg={skin.glass}
            tint={skin.onTop}
            onPress={async () => {
              await sr.refreshLocation();
              await sr.nearby.refetch();
            }}
          />
          <IconBtn icon="globe-outline" bg={skin.glass} tint={skin.onTop} bordered={false} onPress={() => setLangSheet(true)} />
        </View>

        {/* Search */}
        <View style={s.search}>
          <Ionicons name="search" size={21} color="#1A1A1A" />
          <View style={{ flex: 1, justifyContent: 'center' }}>
            {!sr.query && (
              <Animated.Text key={hint} entering={FadeIn.duration(300)} exiting={FadeOut.duration(200)} style={s.hint} pointerEvents="none" numberOfLines={1}>
                {t('searchPh')} “{hints[hint % hints.length]}”
              </Animated.Text>
            )}
            <TextInput value={sr.query} onChangeText={sr.setQuery} style={s.input} returnKeyType="search" autoCorrect={false} />
          </View>
          {sr.query ? (
            <Tap onPress={() => sr.setQuery('')} haptics={false}>
              <Ionicons name="close-circle" size={20} color={colors.faint} />
            </Tap>
          ) : null}
          <View style={s.searchDivider} />
          <VoiceButton onText={sr.setQuery} />
        </View>

        {/* Category tabs: icon over label, underline on the active one */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, paddingHorizontal: 12 }} style={{ marginHorizontal: -18 }}>
          <CatTab label={t('all')} icon="view-grid-outline" active={sr.category === 'all'} color={skin.onTop} onPress={() => sr.setCategory('all')} />
          {cats.map((c) => (
            <CatTab
              key={c.id}
              label={c.label}
              icon={categoryIcon(c.id)}
              color={skin.onTop}
              active={sr.category === c.id}
              onPress={() => sr.setCategory(sr.category === c.id ? 'all' : c.id)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={{ paddingHorizontal: 18, gap: 14 }}>
        <ActiveOrdersStrip />

        {customer && !customer.photo_url && (
          <RequiredPhotoCard icon="person" title={t('customerPhotoNeeded')} sub={t('customerPhotoNeededSub')} onUpload={setCustomerPhoto} />
        )}

        {sr.locationStatus === 'denied' && (
          <View style={{ gap: 10 }}>
            <Banner tone="warn" text={t('turnOnLocation')} icon="location-outline" />
            <Btn title={t('allowLocation')} icon="locate" variant="secondary" size="md" onPress={() => sr.refreshLocation()} />
          </View>
        )}

        {/* Big sale-poster banner with real product photos of running offers */}
        {home && (
          <DealsBanner deals={deals} km={km} lang={lang} t={t} onOpen={openShop} />
        )}

        {/* Category picture tiles */}
        {home && sr.category === 'all' && (
          <CategoryTiles
            categories={cats}
            active={sr.category}
            onPick={(c) => sr.setCategory(c)}
            t={t}
          />
        )}

        {/* Auto-sliding offer banners */}
        {home && <PromoCarousel deals={slides} lang={lang} t={t} onOpen={openShop} />}

        {sr.located && (
          <View style={{ gap: 2, marginTop: 4 }}>
            <PosterTitle text={t('shopsAround')} size={24} icon="storefront" />
            <Text style={s.summaryMuted}>
              {t('withinKm', { km })} · {t('openCount', { n: sr.openCount })}
            </Text>
          </View>
        )}
        {/* Filters: distance, open now, offers */}
        {sr.located && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }} style={{ marginHorizontal: -18 }}>
            {RANGES.map((km) => (
              <Pill key={km} label={`${km} km`} icon="navigate-outline" active={sr.radius === km * 1000} onPress={() => sr.setRadius(km * 1000)} />
            ))}
            <View style={s.sep} />
            <Pill label={t('openNow')} dot={colors.open} active={sr.openOnly} onPress={() => sr.setOpenOnly(!sr.openOnly)} />
            <Pill label={t('filterOffers')} icon="flash" active={sr.offersOnly} onPress={() => sr.setOffersOnly(!sr.offersOnly)} activeColor="#7C3AED" />
          </ScrollView>
        )}

      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: skin.top[0] }}>
      {/* The whole screen is the rich yellow, top to bottom */}
      <Backdrop variant="yellow" count={18} />
      <StatusBar style={skin.onTop === '#FFFFFF' ? 'light' : 'dark'} />
      <FlatList
        data={sr.shops}
        keyExtractor={(x) => x.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: 24 }}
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
            tintColor="#1A1A1A"
          />
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 70).duration(380)} style={{ paddingHorizontal: 18 }}>
            <ShopListCard shop={item} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: item.id, q: sr.searching } })} />
          </Animated.View>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={{ gap: 12, paddingHorizontal: 18 }}>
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

const RANGES = [1, 2, 3, 5, 10];

function CatTab({ label, icon, active, color, onPress }: { label: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; active?: boolean; color: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={s.tab} haptics={false}>
      <MaterialCommunityIcons name={icon} size={26} color={color} style={{ opacity: active ? 1 : 0.75 }} />
      <Text style={[s.tabText, { color, opacity: active ? 1 : 0.78 }, active && { fontWeight: '900' }]} numberOfLines={1}>
        {label}
      </Text>
      <View style={[s.tabBar, { backgroundColor: active ? color : 'transparent' }]} />
    </Tap>
  );
}

function Pill({
  label,
  icon,
  dot,
  active,
  activeColor = '#1A1A1A',
  onPress,
}: {
  label: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  dot?: string;
  active?: boolean;
  activeColor?: string;
  onPress: () => void;
}) {
  return (
    <Tap onPress={onPress} style={[s.pill, active && { backgroundColor: activeColor, borderColor: activeColor }]}>
      {dot && <View style={[s.dot, { backgroundColor: active ? '#fff' : dot }]} />}
      {icon && <Ionicons name={icon} size={14} color={active ? '#fff' : colors.ink} />}
      <Text style={[s.pillText, active && { color: '#fff' }]}>{label}</Text>
    </Tap>
  );
}

const s = themed(() =>
  StyleSheet.create({
    hero: { paddingHorizontal: 18, gap: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(61,38,0,0.15)' },
    top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    kicker: { fontSize: 14, fontWeight: '800', letterSpacing: 0.2 },
    big: { fontSize: 30, fontWeight: '900', letterSpacing: -0.8, lineHeight: 36 },
    locText: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      height: 54,
      paddingHorizontal: 16,
      borderRadius: 16,
      backgroundColor: '#FFFFFF',
      shadowColor: '#000',
      shadowOpacity: 0.08,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 3,
    },
    searchDivider: { width: 1, height: 26, backgroundColor: '#E5E5E5' },
    hint: { position: 'absolute', fontSize: 16, color: '#7A7A7A', fontWeight: '500' },
    input: { fontSize: 16, color: '#1A1A1A', height: 52, fontWeight: '600' },
    tab: { alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingTop: 4, minWidth: 64 },
    tabText: { fontSize: 13, fontWeight: '700' },
    tabBar: { height: 4, width: '80%', borderTopLeftRadius: 3, borderTopRightRadius: 3, marginTop: 4 },
    summaryMuted: { color: '#3D2600', fontWeight: '800', fontSize: 14, textAlign: 'center' },
    sep: { width: 1, height: 22, alignSelf: 'center', backgroundColor: 'rgba(61,38,0,0.25)' },
    pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: '#FFFFFF', backgroundColor: '#FFFFFF' },
    pillText: { fontSize: 13, fontWeight: '800', color: colors.ink },
    dot: { width: 8, height: 8, borderRadius: 4 },
  }),
);
