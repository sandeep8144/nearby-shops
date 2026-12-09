import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, LiveDot, Wiggle } from '@/components/Backdrop';
import { PosterTitle } from '@/components/customer/ExploreDeals';
import { Banner, RefreshButton, Tap, Thumb, Toggle, type } from '@/components/kit';
import { MarqueeText } from '@/components/Marquee';
import { ExpiryTag, expiryState, pName, priceLine, StockTag } from '@/components/owner/ProductBits';
import { OfferBadge } from '@/components/OfferBadge';
import { RequiredPhotoCard } from '@/components/RequiredPhotoCard';
import { PayoutPendingCard } from '@/components/owner/PayoutSecurity';
import type { IconName } from '@/components/ui';
import { useMyShop, useMyShopRating, useProducts, useShopOrders, useUpdateShop } from '@/lib/api/hooks';
import { uploadImage } from '@/lib/api/owner';
import { errorKey } from '@/lib/auth';
import { hoursText } from '@/lib/timing';
import { useApp } from '@/lib/store';
import { offerActive, offerBadge } from '@/lib/offers';
import { colors, skinFor, themed } from '@/lib/theme';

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
  const offers = products.filter((p) => offerActive(p.offer));
  const photoOf = (list: typeof products) => list.find((p) => p.image_url)?.image_url ?? null;
  const firstName = shop.owner_name.split(' ')[0];

  /** Upload a required photo and save it on the shop; returns an error key or null. */
  const savePhoto = async (which: 'shop' | 'owner', uri: string) => {
    try {
      const up = await uploadImage(uri, which);
      await update.mutateAsync({ id: shop.id, patch: which === 'shop' ? { photo_path: up.path } : { owner_photo_path: up.path } });
      return null;
    } catch (e) {
      return errorKey(e);
    }
  };

  const toggle = (v: boolean) => update.mutate({ id: shop.id, patch: { is_open: v } });

  const skin = skinFor('owner');

  return (
    <View style={{ flex: 1, backgroundColor: skin.bg }}>
      <StatusBar style={skin.onTop === '#FFFFFF' ? 'light' : 'dark'} />
      <ScrollView
        style={{ backgroundColor: '#EEF8EB' }}
        contentContainerStyle={{ paddingBottom: 32 }}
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
        {/* Deep green header, like a shop signboard */}
        <View style={[s.topBar, { paddingTop: insets.top + 12 }]}>
        <Backdrop variant="green" count={6} />
        <Animated.View entering={FadeIn.duration(300)} style={s.header}>
          <View style={[s.avatarRing, { borderColor: skin.glass }]}>
            <Thumb uri={shop.photo_url} category={shop.category} size={46} radius={14} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.hello, { color: skin.onTopSoft }]} numberOfLines={1}>
              {t('hello', { name: firstName })} 👋
            </Text>
            <MarqueeText text={shop.name} style={[s.shopName, { color: skin.onTop }]} fadeColor={skin.top[0]} />
          </View>
          <RefreshButton bg={skin.glass} tint={skin.onTop} onPress={() => Promise.all([shopQ.refetch(), productsQ.refetch()])} />
        </Animated.View>
        </View>

        {/* White sheet with the rest of the dashboard */}
        <View style={s.sheet}>
          <Backdrop variant="paper" count={22} glows={false} />

          {/* Picture tabs, like a shop's aisle signs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }} style={s.tabs}>
            <QuickTab emoji="🏪" label={t('dashboard')} active />
            <QuickTab emoji="📦" label={t('products')} onPress={() => router.push('/owner/products')} />
            <QuickTab emoji="➕" label={t('addProduct')} onPress={() => router.push('/product-form')} />
            <QuickTab emoji="🧾" label={t('orders')} badge={pendingOrders} onPress={() => router.push('/owner/orders')} />
            <QuickTab emoji="🛵" label={t('homeDelivery')} onPress={() => router.push('/delivery-settings')} />
            <QuickTab emoji="🗺️" label={t('changeLocation')} onPress={() => router.push('/owner/profile')} />
          </ScrollView>

        {/* A change to where customers pay is waiting — the owner can cancel it */}
        <PayoutPendingCard shop={shop} />

        {/* Required photos still missing: ask right here, with Camera / Gallery */}
        {!shop.photo_url && (
          <RequiredPhotoCard icon="storefront" aspect={[4, 3]} title={t('shopPhotoNeeded')} sub={t('shopPhotoNeededSub')} onUpload={(u) => savePhoto('shop', u)} />
        )}
        {!shop.owner_photo_url && (
          <RequiredPhotoCard icon="person" title={t('customerPhotoNeeded')} sub={t('ownerPhotoNeededSub')} onUpload={(u) => savePhoto('owner', u)} />
        )}

        {/* Open / closed: a warm cream card with a big switch */}
        <Animated.View entering={FadeInDown.duration(350)} style={[s.status, !open && s.statusClosed]}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[s.statusTitle, !open && { color: '#B42318' }]} numberOfLines={2}>
              {open ? t('openForCustomers') : t('closedForCustomers')}
            </Text>
            <Text style={s.statusSub}>{open ? t('openSub') : t('closedSub')}</Text>
            <Tap onPress={() => router.push('/shop-hours')} haptics={false} style={s.hoursLink}>
              <Ionicons name="time-outline" size={14} color="#7A4B00" />
              <Text style={s.hoursLinkText} numberOfLines={2}>
                {shop.hours_auto && shop.hours?.length ? t('autoHoursLine', { hours: hoursText(shop.hours) }) : t('setTimings')}
              </Text>
            </Tap>
            <View style={s.statusPill}>
              <LiveDot color={open ? '#16A34A' : '#DC2626'} size={9} />
              <Text style={s.statusPillText}>{(open ? t('open') : t('closed')).toUpperCase()}</Text>
            </View>
          </View>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Wiggle every={3000}>
              <Text style={{ fontSize: 40 }}>{open ? '🏪' : '🔒'}</Text>
            </Wiggle>
            <Toggle value={open} onChange={toggle} size="lg" onColor="#16A34A" />
          </View>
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

        {/* Big light-green banner with picture tiles, like a sale poster */}
        <Animated.View entering={FadeInDown.delay(60).duration(350)}>
          <View style={s.mega}>
            <Backdrop variant="mint" count={10} glows={false} />
            <PosterTitle text={t('yourShopToday')} size={26} icon="sparkles" shadow="#0B5D2E" iconColor="#FFD43B" />
            <View style={s.megaGrid}>
              <Tile i={0} title={t('products')} value={products.length} photo={photoOf(products)} icon="cube" onPress={() => router.push('/owner/products')} />
              <Tile i={1} title={t('offersRunning')} value={offers.length} photo={photoOf(offers)} icon="flash" tint="#7C3AED" onPress={() => router.push('/owner/products')} />
              <Tile i={2} title={t('ordersWaiting')} value={pendingOrders} icon="receipt" tint="#EA580C" onPress={() => router.push('/owner/orders')} />
              <Tile i={3} title={t('addProduct')} icon="add-circle" tint={GREEN} onPress={() => router.push('/product-form')} />
              <Tile i={4} title={t('expiringCount')} value={expiring} icon="time" tint="#D97706" onPress={() => router.push('/owner/products')} />
              <Tile i={5}
                title={`${t('ratingLabel')} (${myRating?.count ?? 0})`}
                value={myRating?.count ? myRating.avg : 0}
                icon="star"
                tint="#F59E0B"
                onPress={() => router.push('/owner/profile')}
              />
            </View>
          </View>
        </Animated.View>

        {/* Running offers: what customers see as deals */}
        {products.length > 0 && (
          <Animated.View entering={FadeInDown.delay(150).duration(350)} style={{ gap: 12 }}>
            <Heading emoji="⚡" title={t('offersRunning')} action={t('seeAll')} onAction={() => router.push('/owner/products')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }} style={{ marginHorizontal: -16 }}>
              {offers.map((p, i) => (
                <Tap key={p.id} onPress={() => router.push({ pathname: '/product-form', params: { id: p.id } })}>
                  <LinearGradient colors={OFFER_CARDS[i % OFFER_CARDS.length]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.offerCard}>
                    <View style={s.offerRing} />
                    <Thumb uri={p.image_url} category={shop.category} size={72} radius={36} style={s.offerPhoto} />
                    <Text style={s.offerName} numberOfLines={1}>
                      {pName(p, lang)}
                    </Text>
                    <View style={s.offerBadge}>
                      <Text style={s.offerBadgeText} numberOfLines={2}>
                        {offerBadge(p.offer!, t)}
                      </Text>
                    </View>
                  </LinearGradient>
                </Tap>
              ))}
              <Tap onPress={() => router.push('/owner/products')} style={s.offerAdd}>
                <View style={s.offerAddIcon}>
                  <Ionicons name="pricetags" size={26} color="#7C3AED" />
                </View>
                <Text style={s.offerAddText}>{t('addOffer')}</Text>
              </Tap>
            </ScrollView>
          </Animated.View>
        )}

        {/* Needs attention */}
        {products.length > 0 && (
          <Animated.View entering={FadeInDown.delay(180).duration(350)} layout={LinearTransition} style={{ gap: 12 }}>
            <Heading emoji="🔔" title={t('needsAttention')} />
            {attention.length === 0 ? (
              <View style={[s.card, s.allGood]}>
                <View style={s.goodIcon}>
                  <Ionicons name="checkmark-done" size={22} color="#fff" />
                </View>
                <Text style={s.goodText}>{t('allGood')}</Text>
              </View>
            ) : (
              <View style={[s.card, { paddingVertical: 4 }]}>
                {attention.slice(0, 5).map((p, i) => (
                  <Tap key={p.id} onPress={() => router.push({ pathname: '/product-form', params: { id: p.id } })} style={[s.row, i > 0 && s.rowLine]}>
                    <Thumb uri={p.image_url} category={shop.category} size={48} radius={12} />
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
          </Animated.View>
        )}

        {/* Recently added */}
        <Animated.View entering={FadeInDown.delay(240).duration(350)} style={{ gap: 12 }}>
          <Heading
            emoji="🛍️"
            title={t('recentlyAdded')}
            action={products.length > 0 ? t('seeAll') : undefined}
            onAction={() => router.push('/owner/products')}
          />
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
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 6 }} style={{ marginHorizontal: -16 }}>
              {products.slice(0, 8).map((p) => (
                <Tap key={p.id} onPress={() => router.push({ pathname: '/product-form', params: { id: p.id } })} style={s.tile}>
                  <Thumb uri={p.image_url} category={shop.category} size={140} radius={0} />
                  {offerActive(p.offer) && (
                    <View style={s.tileBadge}>
                      <OfferBadge offer={p.offer} small />
                    </View>
                  )}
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
        </Animated.View>
        </View>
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

/** Section title: emoji + bold green words, with an optional "See all" link. */
function Heading({ emoji, title, action, onAction }: { emoji: string; title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={s.heading}>
      <Text style={s.headingEmoji}>{emoji}</Text>
      <Text style={s.headingText} numberOfLines={1}>
        {title}
      </Text>
      {action && (
        <Tap onPress={onAction} style={s.seeAll}>
          <Text style={s.seeAllText}>{action}</Text>
          <Ionicons name="chevron-forward" size={14} color="#0B5D2E" />
        </Tap>
      )}
    </View>
  );
}

const OFFER_CARDS: [string, string][] = [
  ['#7C3AED', '#4C1D95'],
  ['#E11D48', '#9F1239'],
  ['#EA580C', '#9A3412'],
  ['#2563EB', '#1E3A8A'],
];

function QuickTab({ emoji, label, active, badge, onPress }: { emoji: string; label: string; active?: boolean; badge?: number; onPress?: () => void }) {
  return (
    <Tap onPress={onPress} style={[s.qtab, active && s.qtabOn]} haptics={false}>
      <Text style={{ fontSize: 30 }}>{emoji}</Text>
      {!!badge && (
        <View style={s.qbadge}>
          <Text style={s.qbadgeText}>{badge}</Text>
        </View>
      )}
      <Text style={[s.qtabText, active && { color: '#0B5D2E', fontWeight: '900' }]} numberOfLines={1}>
        {label}
      </Text>
      <View style={[s.qbar, active && { backgroundColor: '#0B5D2E' }]} />
    </Tap>
  );
}

function Tile({
  i,
  title,
  value,
  photo,
  icon,
  tint = GREEN,
  onPress,
}: {
  i: number;
  title: string;
  value?: number;
  photo?: string | null;
  icon: IconName;
  tint?: string;
  onPress: () => void;
}) {
  const shown = useCountUp(value ?? 0);
  return (
    <Animated.View entering={ZoomIn.delay(120 + i * 80).duration(350)} style={s.tile3Wrap}>
    <Tap onPress={onPress} style={s.tile3}>
      {i === 0 ? (
        <View style={s.tileHead}>
          <Text style={s.tileHeadText} numberOfLines={1}>
            {title}
          </Text>
        </View>
      ) : (
        <Text style={s.tileTitle} numberOfLines={2}>
          {title}
        </Text>
      )}
      {value !== undefined && <Text style={[s.tileValue, { color: tint }]}>{shown}</Text>}
      <View style={s.tileArt}>
        {photo ? (
          <Thumb uri={photo} size="100%" radius={12} style={{ aspectRatio: 1.25 }} />
        ) : (
          <View style={[s.tileIcon, { backgroundColor: tint + '1F' }]}>
            <Ionicons name={icon} size={value === undefined ? 40 : 28} color={tint} />
          </View>
        )}
      </View>
    </Tap>
    </Animated.View>
  );
}

const GREEN = '#0B7A3B';
const SHEET = '#FFFFFF';

const s = themed(() => StyleSheet.create({
  topBar: { paddingHorizontal: 18, paddingBottom: 40, overflow: 'hidden' },
  sheet: { marginTop: -22, overflow: 'hidden', backgroundColor: SHEET, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 18, paddingHorizontal: 16, gap: 20 },
  mega: { overflow: 'hidden', borderRadius: 24, paddingVertical: 18, paddingHorizontal: 12, gap: 14, marginHorizontal: -4 },
  megaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tabs: { marginHorizontal: -16, marginTop: -6, paddingBottom: 2, borderBottomWidth: 1, borderBottomColor: '#E3EFE0' },
  qtab: { alignItems: 'center', gap: 2, paddingTop: 8, paddingHorizontal: 10, minWidth: 74, borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  qtabOn: { backgroundColor: '#E3F5DC' },
  qtabText: { fontSize: 12.5, fontWeight: '700', color: '#3F3F3F' },
  qbar: { height: 4, width: '70%', borderTopLeftRadius: 3, borderTopRightRadius: 3, marginTop: 6, backgroundColor: 'transparent' },
  qbadge: { position: 'absolute', top: 2, right: 10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  qbadgeText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  tileHead: { marginTop: -10, marginHorizontal: -10, alignSelf: 'stretch', backgroundColor: '#0B5D2E', borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, paddingVertical: 7, alignItems: 'center' },
  tileHeadText: { color: '#fff', fontSize: 12.5, fontWeight: '900' },
  tile3Wrap: { width: '31%', flexGrow: 1 },
  tile3: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 10, alignItems: 'center', gap: 4, minHeight: 150, shadowColor: '#0B5D2E', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  tileTitle: { fontSize: 12.5, fontWeight: '800', color: '#14532D', textAlign: 'center', lineHeight: 16 },
  tileValue: { fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  tileArt: { width: '100%', marginTop: 'auto', alignItems: 'center' },
  tileIcon: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  statusClosed: { backgroundColor: '#FDECEC' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 6, backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  statusPillText: { fontSize: 12, fontWeight: '900', color: '#1A1A1A', letterSpacing: 0.6 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarRing: { padding: 2, borderRadius: 17, borderWidth: 2, borderColor: colors.brandLine },
  hello: { fontSize: 14, color: colors.muted, fontWeight: '800' },
  shopName: { fontSize: 26, fontWeight: '900', color: colors.ink, letterSpacing: -0.7 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 20, padding: 16, backgroundColor: '#FDF0D9' },
  statusTitle: { color: '#0B6B34', fontSize: 21, fontWeight: '900', letterSpacing: -0.4 },
  hoursLink: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 2 },
    hoursLinkText: { fontSize: 12.5, fontWeight: '800', color: '#7A4B00', textDecorationLine: 'underline', flexShrink: 1 },
    statusSub: { color: '#4B4B4B', fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headingEmoji: { fontSize: 22 },
  headingText: { flex: 1, fontSize: 21, fontWeight: '900', color: '#0B5D2E', letterSpacing: -0.4 },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#DFF6CF', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  seeAllText: { fontSize: 13, fontWeight: '800', color: '#0B5D2E' },
  offerCard: { width: 150, height: 190, borderRadius: 22, padding: 12, alignItems: 'center', gap: 8, overflow: 'hidden' },
  offerRing: { position: 'absolute', right: -40, top: -40, width: 130, height: 130, borderRadius: 65, backgroundColor: 'rgba(255,255,255,0.12)' },
  offerPhoto: { borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' },
  offerName: { color: '#fff', fontSize: 16, fontWeight: '900' },
  offerBadge: { marginTop: 'auto', alignSelf: 'stretch', backgroundColor: '#FFE14D', borderRadius: 12, paddingVertical: 6, paddingHorizontal: 6 },
  offerBadgeText: { color: '#1A1A1A', fontSize: 12, fontWeight: '900', textAlign: 'center' },
  offerAdd: { width: 130, height: 190, borderRadius: 22, borderWidth: 2, borderStyle: 'dashed', borderColor: '#A78BFA', backgroundColor: '#F5F3FF', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12 },
  offerAddIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#EDE9FE', alignItems: 'center', justifyContent: 'center' },
  offerAddText: { fontSize: 14, fontWeight: '900', color: '#5B21B6', textAlign: 'center' },
  goodIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center' },
  goodText: { flex: 1, fontSize: 16, fontWeight: '800', color: '#14532D' },
  tileBadge: { position: 'absolute', top: 8, left: 8 },
  card: { backgroundColor: colors.card, borderRadius: 22, paddingHorizontal: 14, shadowColor: '#0B5D2E', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  allGood: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, backgroundColor: '#ECFDF3' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  rowTitle: { fontSize: 15.5, fontWeight: '800', color: colors.ink },
  link: { color: colors.brand, fontWeight: '700', fontSize: 14 },
  tile: { width: 140, backgroundColor: colors.card, borderRadius: 20, overflow: 'hidden', shadowColor: '#0B5D2E', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  price: { fontSize: 14, color: '#0B7A3B', fontWeight: '900' },
  firstProduct: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 },
  newOrders: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: colors.brandLine },
  newOrdersIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  newOrdersText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.brandDark },
  firstIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
}));
