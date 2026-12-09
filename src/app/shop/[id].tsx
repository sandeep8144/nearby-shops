import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  Extrapolation,
  FadeIn,
  interpolate,
  SlideInDown,
  SlideOutDown,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop } from '@/components/Backdrop';
import { ShopGallery } from '@/components/customer/ShopGallery';
import { Banner, Btn, elevation, Empty, IconBtn, RefreshButton, Tap, Thumb, type } from '@/components/kit';
import { ExpiryTag, pAltName, pName } from '@/components/owner/ProductBits';
import { OpenPill, QtyStepper } from '@/components/shared';
import { categoryLabel } from '@/lib/categories';
import { activeHours, durationText, expressWindow, hoursText } from '@/lib/timing';
import { usePublicProducts, usePublicShop, useShopReviews } from '@/lib/api/hooks';
import { Stars } from '@/components/Rating';
import { dateLabel } from '@/components/OrderTimeline';
import type { ProductRow } from '@/lib/api/types';
import { baseUnitOf, cartStep, formatBaseQty, lineSaved, lineTotal, money, packLabel } from '@/lib/format';
import { QtyPickerSheet } from '@/components/customer/QtyPickerSheet';
import { offerActive } from '@/lib/offers';
import { OfferBadge } from '@/components/OfferBadge';
import { distanceMeters, formatDistance, walkMinutes } from '@/lib/geo';
import { callNumber, openDirections } from '@/lib/links';
import { productMatches } from '@/lib/search';
import { useApp } from '@/lib/store';
import { colors, themed, skinFor } from '@/lib/theme';
import { VoiceButton } from '@/components/VoiceButton';
import { hintList } from '@/lib/hints';

const HERO = 240;

/** Sold by weight / volume: the customer chooses the amount (50 g, 100 g, 2 kg…). */
const loose = (p: ProductRow) => ['g', 'ml'].includes(baseUnitOf(p.unit));

export default function ShopScreen() {
  const { id, q } = useLocalSearchParams<{ id: string; q?: string }>();
  const { t, lang, location, cart, setCartQty } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const shopQ = usePublicShop(id);
  const productsQ = usePublicProducts(id);
  const reviews = useShopReviews(id).data ?? [];
  const [query, setQuery] = useState(q ?? '');
  const [picker, setPicker] = useState<ProductRow | null>(null);
  const y = useSharedValue(0);

  const products = useMemo(() => (productsQ.data ?? []).filter((p) => productMatches(p, query)), [productsQ.data, query]);
  const shopCart = cart[id] ?? {};
  const lines = Object.values(shopCart);
  const cartTotal = lines.reduce((sum, l) => sum + lineTotal(l.product, l.baseQty), 0);
  const cartSaved = lines.reduce((sum, l) => sum + lineSaved(l.product, l.baseQty), 0);

  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  const barStyle = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [HERO - 120, HERO - 60], [0, 1], Extrapolation.CLAMP) }));

  const shop = shopQ.data;
  if (!shop) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F9BC3A', padding: 24 }}>
        {shopQ.isPending ? (
          <ActivityIndicator color={colors.brand} />
        ) : (
          <Empty icon="storefront-outline" title={t('somethingWrong')} action={<Btn title={t('back')} size="md" onPress={() => router.back()} />} />
        )}
      </View>
    );
  }

  const distance = distanceMeters(location, shop);

  const renderProduct = (p: ProductRow) => {
    const qty = shopCart[p.id]?.baseQty ?? 0;
    const step = cartStep(p);
    const alt = pAltName(p, lang);
    // Shops that count stock: nothing left → "Out of stock"; a little left → "Only N left".
    const left = p.stock_qty ?? null;
    const soldOut = left !== null && left < step;
    const few = left !== null && !soldOut && left <= step * 5;
    const canAddMore = left === null || qty + step <= left;
    return (
      <Animated.View key={p.id} entering={FadeIn.duration(200)} style={[s.product, soldOut && { opacity: 0.55 }]}>
        <Thumb uri={p.image_url} category={shop.category} size={76} radius={16} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.pName} numberOfLines={2}>
            {pName(p, lang)}
          </Text>
          {alt && (
            <Text style={type.small} numberOfLines={1}>
              {alt}
            </Text>
          )}
          <Text style={s.price}>
            {money(p.price)} <Text style={s.per}>/ {packLabel(p.unit_qty, p.unit, t)}</Text>
          </Text>
          {offerActive(p.offer) && <OfferBadge offer={p.offer} />}
          <ExpiryTag expiry={p.expiry} t={t} compact />
          {few && <Text style={s.fewLeft}>{t('onlyLeft', { qty: formatBaseQty(left, p.unit, t) })}</Text>}
          {p.ready_in_min ? <Text style={s.readyIn}>⏱ {t('readyInLabel', { time: durationText(p.ready_in_min, t) })}</Text> : null}
        </View>
        {soldOut ? (
          <View style={s.soldOut}>
            <Text style={s.soldOutText}>{t('outOfStock')}</Text>
          </View>
        ) : shop.is_open &&
          (qty > 0 ? (
            <View style={{ alignItems: 'center', gap: 4 }}>
              <QtyStepper
                label={formatBaseQty(qty, p.unit, t)}
                onMinus={() => setCartQty(p, qty - step >= step ? qty - step : qty > step ? step : 0)}
                onPlus={() => (canAddMore ? setCartQty(p, qty + step) : undefined)}
                onLabelPress={() => setPicker(p)}
              />
              {lineSaved(p, qty) > 0 && <Text style={s.lineFull}>{money(lineTotal({ ...p, offer: null }, qty))}</Text>}
              <Text style={s.lineTotal}>{money(lineTotal(p, qty))}</Text>
            </View>
          ) : (
            <Tap onPress={() => (loose(p) ? setPicker(p) : setCartQty(p, step))} style={s.add}>
              <Ionicons name="add" size={18} color={colors.brand} />
              <Text style={s.addText}>{t('add')}</Text>
            </Tap>
          ))}
      </Animated.View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: skinFor('customer').top[0] }}>
      <Backdrop variant="yellow" count={14} />
      <StatusBar style="light" />

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: lines.length ? 120 : 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={shopQ.isRefetching || productsQ.isRefetching}
            onRefresh={() => {
              shopQ.refetch();
              productsQ.refetch();
            }}
            tintColor="#fff"
            progressViewOffset={insets.top + 40}
          />
        }
      >
        {/* Shop photo, then the owner's photo — swipe or let it slide */}
        <ShopGallery
          height={HERO}
          shopPhoto={shop.photo_url}
          ownerPhoto={shop.owner_photo_url}
          ownerName={shop.owner_name}
          ownerLabel={t('ownerPhoto')}
          category={shop.category}
        />
        <View style={[s.sheet, { marginTop: -36 }]}>
          {/* Info */}
          <View style={[s.info, elevation]}>
            <Text style={type.title}>{shop.name}</Text>
            {shop.rating_count > 0 ? (
              <Stars value={shop.rating_avg} count={shop.rating_count} size={15} />
            ) : (
              <Text style={type.small}>{t('notRated')}</Text>
            )}
            <Text style={s.meta}>
              {categoryLabel(shop.category, t, lang, shop.category_request)} · {formatDistance(distance)} · {t('minWalk', { n: walkMinutes(distance) })}
            </Text>
            {activeHours(shop) ? (
              <View style={s.addr}>
                <Ionicons name="time-outline" size={15} color={colors.muted} />
                <Text style={[type.small, { flex: 1 }]} numberOfLines={2}>
                  {t('openTimes', { hours: hoursText(activeHours(shop)) })}
                </Text>
              </View>
            ) : null}
            {shop.express?.length ? (
              <View style={s.addr}>
                <Ionicons name="flash-outline" size={15} color="#DC2626" />
                <Text style={[type.small, { flex: 1, color: '#B91C1C', fontWeight: '700' }]} numberOfLines={3}>
                  {t('urgentAvailable')}:{' '}
                  {shop.express.map((o) => `${expressWindow(o, t)} +${o.fee_type === 'amount' ? `₹${o.fee}` : `${o.fee}%`}`).join(' · ')}
                </Text>
              </View>
            ) : null}
            {shop.address ? (
              <View style={s.addr}>
                <Ionicons name="location-outline" size={15} color={colors.muted} />
                <Text style={[type.small, { flex: 1 }]} numberOfLines={2}>
                  {shop.address}
                </Text>
              </View>
            ) : null}
            <View style={s.actions}>
              <OpenPill open={shop.is_open} />
              <View style={{ flex: 1 }} />
              <Btn title={t('call')} icon="call-outline" variant="outline" size="sm" onPress={() => callNumber(shop.mobile)} />
              <Btn title={t('directions')} icon="navigate-outline" variant="secondary" size="sm" onPress={() => openDirections(shop, shop.name)} />
            </View>
          </View>

          {!shop.is_open && <Banner tone="warn" text={t('shopClosedBanner')} icon="lock-closed-outline" />}

          {/* Product search */}
          <View style={s.search}>
            <Ionicons name="search" size={18} color={colors.faint} />
            <TextInput value={query} onChangeText={setQuery} placeholder={`${t('searchProducts')} — ${hintList(lang)}`} placeholderTextColor={colors.faint} style={s.input} autoCorrect={false} />
            {query ? (
              <Tap onPress={() => setQuery('')} haptics={false}>
                <Ionicons name="close-circle" size={18} color={colors.faint} />
              </Tap>
            ) : null}
            <VoiceButton onText={setQuery} size={32} />
          </View>

          <Text style={s.poster}>
            {t('products')} · {products.length}
          </Text>
          {productsQ.isPending ? (
            <ActivityIndicator color={colors.brand} style={{ marginTop: 20 }} />
          ) : products.length === 0 ? (
            <Empty icon="basket-outline" title={query ? t('noResultsFor', { q: query }) : t('noProducts')} />
          ) : (
            <View style={s.list}>
              {products.map((p, i) => (
                <React.Fragment key={p.id}>
                  {i > 0 && <View style={s.sep} />}
                  {renderProduct(p)}
                </React.Fragment>
              ))}
            </View>
          )}
          {reviews.length > 0 && (
            <View style={{ gap: 10 }}>
              <Text style={type.heading}>
                {t('reviews')} · {reviews.length}
              </Text>
              {reviews.slice(0, 6).map((r, i) => (
                <Animated.View key={i} entering={FadeIn.delay(i * 60)} style={s.review}>
                  <View style={s.reviewHead}>
                    <View style={s.reviewAvatar}>
                      <Text style={s.reviewInitial}>{r.customer_name[0]?.toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.reviewName}>{r.customer_name}</Text>
                      <Text style={type.small}>{dateLabel(r.created_at)}</Text>
                    </View>
                    <Stars value={r.stars} size={13} showValue={false} />
                  </View>
                  {r.comment ? <Text style={type.body}>{r.comment}</Text> : null}
                </Animated.View>
              ))}
            </View>
          )}
        </View>
      </Animated.ScrollView>

      {/* Sticky title bar + back */}
      <Animated.View style={[s.bar, { paddingTop: insets.top + 8 }, barStyle]} pointerEvents="none">
        <Text style={s.barTitle} numberOfLines={1}>
          {shop.name}
        </Text>
      </Animated.View>
      <View style={[s.back, { top: insets.top + 8 }]}>
        <IconBtn icon="arrow-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/customer'))} bordered={false} />
      </View>
      <View style={[s.refresh, { top: insets.top + 8 }]}>
        <RefreshButton
          onPress={() => Promise.all([shopQ.refetch(), productsQ.refetch()])}
        />
      </View>

      {/* Cart */}
      {lines.length > 0 && (
        <Animated.View entering={SlideInDown.duration(250)} exiting={SlideOutDown.duration(200)} style={[s.cartWrap, { paddingBottom: insets.bottom + 12 }]}>
          <Tap onPress={() => router.push({ pathname: '/checkout/[shopId]', params: { shopId: shop.id } })} style={s.cart}>
            <View style={s.cartCount}>
              <Text style={s.cartCountText}>{lines.length}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.cartSmall}>{t('items', { n: lines.length })}</Text>
              <Text style={s.cartTotal}>
                {money(cartTotal)}
                {cartSaved > 0 ? <Text style={s.cartSaved}>  {t('youSave', { amount: money(cartSaved) })}</Text> : null}
              </Text>
            </View>
            <Text style={s.cartCta}>{t('viewCart')}</Text>
            <Ionicons name="arrow-forward" size={18} color="#fff" />
          </Tap>
        </Animated.View>
      )}
      {picker && (
        <QtyPickerSheet
          key={picker.id}
          product={picker}
          name={pName(picker, lang)}
          current={shopCart[picker.id]?.baseQty ?? 0}
          max={picker.stock_qty ?? null}
          onClose={() => setPicker(null)}
          onPick={(q) => setCartQty(picker, q)}
        />
      )}
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  poster: { fontSize: 24, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.4, textShadowColor: '#3D2600', textShadowOffset: { width: 2, height: 3 }, textShadowRadius: 0.5 },
  sheet: { paddingHorizontal: 16, gap: 16 },
  info: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 18, gap: 6, borderWidth: 3, borderColor: '#FFE14D' },
  meta: { fontSize: 14, color: colors.muted },
  addr: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 50, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#FFFFFF', shadowColor: '#3D2600', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  input: { flex: 1, fontSize: 15, color: colors.ink },
  list: { backgroundColor: '#FFFFFF', borderRadius: 22, paddingHorizontal: 12, shadowColor: '#3D2600', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  sep: { height: 1, backgroundColor: colors.line, marginLeft: 88 },
  product: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  readyIn: { fontSize: 12, fontWeight: '800', color: '#0E7C66' },
  fewLeft: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  soldOut: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, backgroundColor: '#FEE2E2' },
  soldOutText: { fontSize: 12, fontWeight: '800', color: '#B91C1C' },
  pName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  price: { fontSize: 16, fontWeight: '800', color: colors.ink },
  per: { fontSize: 12, fontWeight: '600', color: colors.muted },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.25,
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  addText: { fontWeight: '800', color: colors.brand },
  lineTotal: { fontSize: 12, fontWeight: '700', color: colors.inkSoft },
  lineFull: { fontSize: 11, fontWeight: '600', color: colors.faint, textDecorationLine: 'line-through' },
  cartSaved: { fontSize: 12, fontWeight: '800', color: '#BBF7D0' },
  review: { backgroundColor: '#FFF4CF', borderRadius: 18, padding: 14, gap: 8 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reviewAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  reviewInitial: { fontWeight: '800', color: colors.brand },
  reviewName: { fontSize: 14, fontWeight: '700', color: colors.ink },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, paddingBottom: 12, paddingHorizontal: 64, alignItems: 'center', backgroundColor: '#E08A00' },
  barTitle: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 8 },
  back: { position: 'absolute', left: 14 },
  refresh: { position: 'absolute', right: 14 },
  cartWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10 },
  cart: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 62, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.brand },
  cartCount: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  cartCountText: { color: '#fff', fontWeight: '800' },
  cartSmall: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600' },
  cartTotal: { color: '#fff', fontSize: 18, fontWeight: '800' },
  cartCta: { color: '#fff', fontWeight: '800', fontSize: 15 },
}));
