import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Btn, elevation, RefreshButton, Section, Tap, Thumb, Toggle, type } from '@/components/kit';
import { MarqueeText } from '@/components/Marquee';
import { ExpiryTag, expiryState, pName, priceLine, StockTag } from '@/components/owner/ProductBits';
import { ShopFront } from '@/components/owner/ShopFront';
import type { IconName } from '@/components/ui';
import { useMyShop, useMyShopRating, useProducts, useShopOrders, useUpdateShop } from '@/lib/api/hooks';
import { useApp } from '@/lib/store';
import { colors, gradients, themed } from '@/lib/theme';

export default function OwnerHome() {
  const { t, lang } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const shopQ = useMyShop();
  const shop = shopQ.data!;
  const productsQ = useProducts(shop.id);
  const update = useUpdateShop();
  const myRating = useMyShopRating().data;
  const pendingOrders = (useShopOrders().data ?? []).filter((o) => o.status === 'pending').length;
  const products = useMemo(() => productsQ.data ?? [], [productsQ.data]);

  const attention = useMemo(
    () =>
      products.filter((p) => {
        const e = expiryState(p.expiry);
        return !p.in_stock || (e && e.tone !== 'ok');
      }),
    [products],
  );
  const expiring = products.filter((p) => {
    const e = expiryState(p.expiry);
    return e && e.tone !== 'ok';
  }).length;
  const open = shop.is_open;
  const firstName = shop.owner_name.split(' ')[0];

  const toggle = (v: boolean) => update.mutate({ id: shop.id, patch: { is_open: v } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 18, paddingBottom: 32, gap: 22 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={shopQ.isRefetching || productsQ.isRefetching}
            onRefresh={() => {
              shopQ.refetch();
              productsQ.refetch();
            }}
            tintColor={colors.brand}
          />
        }
      >
        {/* Header: shop identity (long names glide like a shop ticker) */}
        <Animated.View entering={FadeIn.duration(300)} style={s.header}>
          <View style={s.avatarRing}>
            <Thumb uri={shop.photo_url} category={shop.category} size={46} radius={14} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.hello} numberOfLines={1}>
              {t('hello', { name: firstName })} 👋
            </Text>
            <MarqueeText text={shop.name} style={s.shopName} fadeColor={colors.bg} />
          </View>
          <RefreshButton onPress={() => Promise.all([shopQ.refetch(), productsQ.refetch()])} />
        </Animated.View>

        {/* Open / closed with a real rolling shutter */}
        <Animated.View entering={FadeInDown.duration(350)}>
          <LinearGradient colors={open ? gradients.brand : gradients.closedCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.status}>
            <View style={s.statusGlow} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.statusOver}>{t('statusLabel')}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={[s.dot, { backgroundColor: open ? '#4ADE80' : '#F87171' }]} />
                  <Text style={s.statusTitle} numberOfLines={2}>
                    {open ? t('openForCustomers') : t('closedForCustomers')}
                  </Text>
                </View>
                <Text style={s.statusSub}>{open ? t('openSub') : t('closedSub')}</Text>
              </View>
              <Toggle value={open} onChange={toggle} size="lg" onColor="#22C55E" />
            </View>
            <ShopFront open={open} label={(open ? t('open') : t('closed')).toUpperCase()} />
          </LinearGradient>
        </Animated.View>
        {update.isError && <Banner tone="error" text={t('somethingWrong')} />}
        {pendingOrders > 0 && (
          <Animated.View entering={FadeIn.duration(250)}>
            <Tap onPress={() => router.push('/owner/orders')} style={s.newOrders}>
              <View style={s.newOrdersIcon}>
                <Ionicons name="receipt" size={18} color="#fff" />
              </View>
              <Text style={s.newOrdersText}>{t('newOrdersBanner', { n: pendingOrders })}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.brandDark} />
            </Tap>
          </Animated.View>
        )}

        {/* Stats */}
        <Animated.View entering={FadeInDown.delay(60).duration(350)} style={s.stats}>
          <Stat icon="cube-outline" label={t('products')} value={products.length} color={colors.brand} />
          <Stat icon="star-outline" label={`${t('ratingLabel')} (${myRating?.count ?? 0})`} value={myRating?.count ? myRating.avg : 0} color="#F59E0B" />
          <Stat icon="time-outline" label={t('expiringCount')} value={expiring} color={colors.warn} />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).duration(350)} style={{ flexDirection: 'row', gap: 10 }}>
          <Btn title={t('addProduct')} icon="add" onPress={() => router.push('/product-form')} style={{ flex: 1 }} />
          <Btn title={t('products')} icon="list" variant="outline" onPress={() => router.push('/owner/products')} style={{ flex: 0.7 }} />
        </Animated.View>

        {/* Needs attention */}
        {products.length > 0 && (
          <Animated.View entering={FadeInDown.delay(180).duration(350)} layout={LinearTransition}>
            <Section title={t('needsAttention')}>
              {attention.length === 0 ? (
                <View style={[s.card, s.allGood]}>
                  <Ionicons name="checkmark-done-circle" size={22} color={colors.open} />
                  <Text style={[type.body, { fontWeight: '600' }]}>{t('allGood')}</Text>
                </View>
              ) : (
                <View style={[s.card, { paddingVertical: 4 }]}>
                  {attention.slice(0, 5).map((p, i) => (
                    <Tap
                      key={p.id}
                      onPress={() => router.push({ pathname: '/product-form', params: { id: p.id } })}
                      style={[s.row, i > 0 && s.rowLine]}
                    >
                      <Thumb uri={p.image_url} category={shop.category} size={44} radius={10} />
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={s.rowTitle} numberOfLines={1}>
                          {pName(p, lang)}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <StockTag inStock={p.in_stock} t={t} />
                          <ExpiryTag expiry={p.expiry} t={t} compact />
                        </View>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                    </Tap>
                  ))}
                </View>
              )}
            </Section>
          </Animated.View>
        )}

        {/* Recently added */}
        <Animated.View entering={FadeInDown.delay(240).duration(350)}>
          <Section
            title={t('recentlyAdded')}
            action={
              products.length > 0 ? (
                <Tap onPress={() => router.push('/owner/products')}>
                  <Text style={s.link}>{t('seeAll')}</Text>
                </Tap>
              ) : undefined
            }
          >
            {productsQ.isPending ? (
              <View style={[s.card, { height: 120 }]} />
            ) : products.length === 0 ? (
              <Tap onPress={() => router.push('/product-form')} style={[s.card, s.firstProduct]}>
                <View style={s.firstIcon}>
                  <Ionicons name="camera-outline" size={24} color={colors.brand} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={type.heading}>{t('noProducts')}</Text>
                  <Text style={type.small}>{t('noProductsSub')}</Text>
                </View>
                <Ionicons name="add-circle" size={28} color={colors.brand} />
              </Tap>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {products.slice(0, 8).map((p) => (
                  <Tap key={p.id} onPress={() => router.push({ pathname: '/product-form', params: { id: p.id } })} style={[s.tile, elevation]}>
                    <Thumb uri={p.image_url} category={shop.category} size={136} radius={0} />
                    <View style={{ padding: 10, gap: 2 }}>
                      <Text style={s.rowTitle} numberOfLines={1}>
                        {pName(p, lang)}
                      </Text>
                      <Text style={s.price}>{priceLine(p, t)}</Text>
                    </View>
                  </Tap>
                ))}
              </ScrollView>
            )}
          </Section>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

/** Number that counts up to its value, like a shop counter display. */
function useCountUp(target: number) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const from = 0;
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / 700);
      const eased = 1 - (1 - p) ** 3;
      setV(from + (target - from) * eased);
      if (p >= 1) clearInterval(id);
    }, 16);
    return () => clearInterval(id);
  }, [target]);
  return Number.isInteger(target) ? Math.round(v) : Math.round(v * 10) / 10;
}

function Stat({ icon, label, value, color }: { icon: IconName; label: string; value: number; color: string }) {
  const shown = useCountUp(value);
  return (
    <View style={[s.stat]}>
      <View style={[s.statIcon, { backgroundColor: color + '1A' }]}>
        <Ionicons name={icon} size={17} color={color} />
      </View>
      <Text style={s.statValue}>{shown}</Text>
      <Text style={s.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarRing: { padding: 2, borderRadius: 17, borderWidth: 2, borderColor: colors.brandLine },
  hello: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  shopName: { fontSize: 21, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 },
  status: { gap: 16, borderRadius: 22, padding: 18, overflow: 'hidden' },
  statusGlow: { position: 'absolute', right: -60, top: -70, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.08)' },
  statIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  statusOver: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  statusTitle: { flexShrink: 1, color: '#fff', fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  statusSub: { color: 'rgba(255,255,255,0.78)', fontSize: 13, lineHeight: 18 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 16, padding: 14, gap: 4, borderWidth: 1, borderColor: colors.line },
  statValue: { fontSize: 24, fontWeight: '800', color: colors.ink, letterSpacing: -0.5, marginTop: 4 },
  statLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  card: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 },
  allGood: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  link: { color: colors.brand, fontWeight: '700', fontSize: 14 },
  tile: { width: 136, backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  price: { fontSize: 13, color: colors.brandDark, fontWeight: '700' },
  firstProduct: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 },
  newOrders: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: colors.brandLine },
  newOrdersIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  newOrdersText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.brandDark },
  firstIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
}));
