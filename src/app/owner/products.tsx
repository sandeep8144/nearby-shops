import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Btn, Empty, FilterChip, IconBtn, RefreshButton, Tap, Thumb, Toggle, type } from '@/components/kit';
import { ExpiryTag, expiryState, pAltName, pName, priceLine } from '@/components/owner/ProductBits';
import { useMyShop, useProducts, useToggleStock } from '@/lib/api/hooks';
import type { ProductRow } from '@/lib/api/types';
import { normalize } from '@/lib/search';
import { useApp } from '@/lib/store';
import { OwnerHeader } from '@/components/owner/OwnerHeader';
import { Backdrop } from '@/components/Backdrop';
import { colors, themed } from '@/lib/theme';
import { VoiceButton } from '@/components/VoiceButton';
import { OfferBadge } from '@/components/OfferBadge';
import { offerActive } from '@/lib/offers';

type Filter = 'all' | 'in' | 'out' | 'exp';

function searchable(p: ProductRow) {
  return normalize(Object.values(p.names).join(' '));
}

export default function OwnerProducts() {
  const { t, lang } = useApp();
  const router = useRouter();
  const shop = useMyShop().data!;
  const q = useProducts(shop.id);
  const toggle = useToggleStock(shop.id);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const all = useMemo(() => q.data ?? [], [q.data]);
  const counts = useMemo(
    () => ({
      all: all.length,
      in: all.filter((p) => p.in_stock).length,
      out: all.filter((p) => !p.in_stock).length,
      exp: all.filter((p) => expiryState(p.expiry)?.tone === 'soon' || expiryState(p.expiry)?.tone === 'expired').length,
    }),
    [all],
  );
  const list = useMemo(() => {
    const nq = normalize(query);
    return all.filter((p) => {
      if (filter === 'in' && !p.in_stock) return false;
      if (filter === 'out' && p.in_stock) return false;
      if (filter === 'exp') {
        const e = expiryState(p.expiry);
        if (!e || e.tone === 'ok') return false;
      }
      return !nq || searchable(p).includes(nq);
    });
  }, [all, query, filter]);

  const renderItem = ({ item: p }: { item: ProductRow }) => {
    const alt = pAltName(p, lang);
    return (
      <Animated.View layout={LinearTransition.duration(200)} entering={FadeIn.duration(200)}>
        <Tap onPress={() => router.push({ pathname: '/product-form', params: { id: p.id } })} style={s.row} haptics={false}>
          <Thumb uri={p.image_url} category={shop.category} size={68} radius={14} style={!p.in_stock && { opacity: 0.5 }} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[s.name, !p.in_stock && { color: colors.muted }]} numberOfLines={1}>
              {pName(p, lang)}
            </Text>
            {alt && (
              <Text style={type.small} numberOfLines={1}>
                {alt}
              </Text>
            )}
            <Text style={s.price}>{priceLine(p, t)}</Text>
            {offerActive(p.offer) && <OfferBadge offer={p.offer} small />}
            <ExpiryTag expiry={p.expiry} t={t} compact />
          </View>
          <View style={{ alignItems: 'center', gap: 4 }}>
            <Toggle value={p.in_stock} onChange={(v) => toggle.mutate({ id: p.id, inStock: v })} />
            <Text style={[s.stock, { color: p.in_stock ? colors.open : colors.faint }]}>{p.in_stock ? t('inStock') : t('outOfStock')}</Text>
          </View>
        </Tap>
      </Animated.View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#EEF8EB' }}>
      <Backdrop variant="paper" count={18} glows={false} />
      <StatusBar style="light" />
      <OwnerHeader
        title={t('products')}
        subtitle={`${counts.all} · ${t('inStock')} ${counts.in}`}
        right={
          <>
            <RefreshButton onPress={() => q.refetch()} tint="#fff" bg="rgba(255,255,255,0.18)" />
            <IconBtn icon="add" tint="#0B7A3B" bg="#FFE14D" bordered={false} size={44} onPress={() => router.push('/product-form')} />
          </>
        }
      >
      <View style={s.search}>
        <Ionicons name="search" size={18} color={colors.faint} />
        <TextInput value={query} onChangeText={setQuery} placeholder={t('searchProducts')} placeholderTextColor={colors.faint} style={s.searchInput} />
        <VoiceButton onText={setQuery} size={32} />
        {query ? (
          <Tap onPress={() => setQuery('')} haptics={false}>
            <Ionicons name="close-circle" size={18} color={colors.faint} />
          </Tap>
        ) : null}
      </View>
      </OwnerHeader>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
          <FilterChip label={t('all')} count={counts.all} active={filter === 'all'} onPress={() => setFilter('all')} />
          <FilterChip label={t('inStock')} count={counts.in} active={filter === 'in'} onPress={() => setFilter('in')} />
          <FilterChip label={t('outOfStock')} count={counts.out} active={filter === 'out'} onPress={() => setFilter('out')} />
          <FilterChip label={t('expiringSoon')} count={counts.exp} active={filter === 'exp'} onPress={() => setFilter('exp')} />
        </ScrollView>
      </View>

      <FlatList
        data={list}
        keyExtractor={(p) => p.id}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={s.sep} />}
        contentContainerStyle={[{ paddingBottom: 32 }, list.length > 0 && s.listCard]}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.brand} />}
        ListEmptyComponent={
          q.isPending ? undefined : all.length === 0 ? (
            <Empty
              icon="cube-outline"
              title={t('noProducts')}
              body={t('noProductsSub')}
              action={<Btn title={t('addProduct')} icon="add" onPress={() => router.push('/product-form')} size="md" style={{ marginTop: 8, alignSelf: 'stretch' }} />}
            />
          ) : (
            <Empty icon="search-outline" title={t('noShopsSub')} />
          )
        }
      />
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink },
  filters: { gap: 8, paddingHorizontal: 18, paddingVertical: 14 },
  listCard: {
    marginHorizontal: 18,
    backgroundColor: colors.card,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingBottom: 0,
    shadowColor: '#0B5D2E',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
    marginBottom: 32,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, backgroundColor: colors.card },
  sep: { height: 1, backgroundColor: colors.line, marginLeft: 82 },
  name: { fontSize: 16, fontWeight: '800', color: colors.ink },
  price: { fontSize: 14, fontWeight: '700', color: colors.brandDark },
  stock: { fontSize: 11, fontWeight: '600' },
}));
