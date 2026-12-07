import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop } from '@/components/Backdrop';
import { Banner, Btn, Empty, IconBtn, TextField, Thumb, type } from '@/components/kit';
import { pName } from '@/components/owner/ProductBits';
import { QtyStepper } from '@/components/shared';
import { haptic } from '@/components/ui';
import { usePlaceOrder, usePublicShop } from '@/lib/api/hooks';
import type { OrderRow } from '@/lib/api/types';
import { errorKey } from '@/lib/auth';
import { cartStep, formatBaseQty, lineSaved, lineTotal, money } from '@/lib/format';
import { distanceMeters, formatDistance, walkMinutes } from '@/lib/geo';
import { openDirections } from '@/lib/links';
import { useApp } from '@/lib/store';
import { colors, themed, skinFor } from '@/lib/theme';

export default function Checkout() {
  const { shopId } = useLocalSearchParams<{ shopId: string }>();
  const { t, lang, cart, setCartQty, clearCart, location } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const shop = usePublicShop(shopId).data;
  const place = usePlaceOrder();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<OrderRow | null>(null);

  const lines = Object.values(cart[shopId] ?? {});
  const total = lines.reduce((sum, l) => sum + lineTotal(l.product, l.baseQty), 0);
  const saved = lines.reduce((sum, l) => sum + lineSaved(l.product, l.baseQty), 0);

  if (placed) {
    return (
      <View style={[s.done, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 20 }]}>
        <Backdrop variant="yellow" count={14} />
        <View style={{ alignItems: 'center', gap: 14, flex: 1, justifyContent: 'center' }}>
          <Animated.View entering={ZoomIn.duration(350)} style={s.check}>
            <Ionicons name="checkmark" size={46} color="#fff" />
          </Animated.View>
          <Animated.Text entering={FadeIn.delay(150)} style={type.title}>
            {t('orderPlaced')}
          </Animated.Text>
          <Animated.View entering={FadeInDown.delay(250).duration(300)} style={s.codeCard}>
            <Text style={type.overline}>{t('pickupCode')}</Text>
            <Text style={s.code}>{placed.code}</Text>
            <Text style={[type.small, { textAlign: 'center' }]}>{t('orderPlacedSub', { code: placed.code })}</Text>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(350).duration(300)} style={s.pickupCard}>
            <Ionicons name="storefront-outline" size={20} color={colors.brand} />
            <View style={{ flex: 1 }}>
              <Text style={type.small}>{t('pickupAt')}</Text>
              <Text style={s.pickupShop}>{shop?.name}</Text>
            </View>
            <Text style={s.total}>{money(placed.total)}</Text>
          </Animated.View>
        </View>
        <View style={{ gap: 10, alignSelf: 'stretch', paddingHorizontal: 20 }}>
          {shop && <Btn title={t('directions')} icon="navigate-outline" variant="secondary" onPress={() => openDirections(shop, shop.name)} />}
          <Btn
            title={t('viewOrders')}
            icon="bag-handle-outline"
            onPress={() => {
              router.dismissAll();
              router.replace('/customer/orders');
            }}
          />
        </View>
      </View>
    );
  }

  const submit = async () => {
    if (!shop || lines.length === 0) return;
    setError(null);
    try {
      const order = await place.mutateAsync({
        shop_id: shop.id,
        items: lines.map((l) => ({ product_id: l.product.id, base_qty: l.baseQty })),
        note: note.trim() || undefined,
      });
      clearCart(shop.id);
      haptic('success');
      setPlaced(order);
    } catch (e) {
      haptic('warning');
      setError(t(errorKey(e)));
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: skinFor('customer').top[0] }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Backdrop variant="yellow" count={14} />
      <View style={[s.header, { paddingTop: Platform.OS === 'ios' ? 14 : insets.top + 8 }]}>
        <IconBtn icon="close" onPress={() => router.back()} />
        <Text style={s.poster}>{t('cart')}</Text>
        {lines.length ? (
          <Btn title={t('clearCart')} variant="ghost" size="sm" onPress={() => clearCart(shopId)} />
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {lines.length === 0 ? (
        <Empty icon="cart-outline" title={t('nothingInCart')} action={<Btn title={t('continueShopping')} size="md" onPress={() => router.back()} />} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {shop && (
            <View style={s.card}>
              <View style={s.shopRow}>
                <Thumb uri={shop.photo_url} category={shop.category} size={48} radius={12} />
                <View style={{ flex: 1 }}>
                  <Text style={type.heading}>{shop.name}</Text>
                  <Text style={type.small}>
                    {formatDistance(distanceMeters(location, shop))} · {t('minWalk', { n: walkMinutes(distanceMeters(location, shop)) })}
                  </Text>
                </View>
              </View>
            </View>
          )}

          <View style={[s.card, { paddingVertical: 4 }]}>
            {lines.map((l, i) => {
              const step = cartStep(l.product);
              return (
                <View key={l.product.id} style={[s.line, i > 0 && s.lineSep]}>
                  <Thumb uri={l.product.image_url} category={shop?.category} size={48} radius={10} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.lineName} numberOfLines={1}>
                      {pName(l.product, lang)}
                    </Text>
                    <Text style={s.linePrice}>{money(lineTotal(l.product, l.baseQty))}</Text>
                  </View>
                  <QtyStepper
                    compact
                    label={formatBaseQty(l.baseQty, l.product.unit, t)}
                    onMinus={() => setCartQty(l.product, l.baseQty - step)}
                    onPlus={() => setCartQty(l.product, l.baseQty + step)}
                  />
                </View>
              );
            })}
          </View>

          <TextField label={t('noteForShop')} icon="chatbubble-ellipses-outline" value={note} onChangeText={setNote} maxLength={300} multiline />

          <View style={[s.card, { padding: 16, gap: 10 }]}>
            <View style={s.sumRow}>
              <Text style={type.body}>{t('items', { n: lines.length })}</Text>
              <Text style={type.body}>{money(total + saved)}</Text>
            </View>
            {saved > 0 && (
              <View style={s.sumRow}>
                <Text style={[type.body, { color: '#7C3AED', fontWeight: '800' }]}>{t('offer')}</Text>
                <Text style={[type.body, { color: '#7C3AED', fontWeight: '800' }]}>− {money(saved)}</Text>
              </View>
            )}
            <View style={[s.sumRow, { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 }]}>
              <Text style={type.heading}>{t('total')}</Text>
              <Text style={s.total}>{money(total)}</Text>
            </View>
            {saved > 0 && (
              <View style={s.savedNote}>
                <Ionicons name="flash" size={16} color="#fff" />
                <Text style={s.savedText}>{t('youSave', { amount: money(saved) })}</Text>
              </View>
            )}
            <View style={s.payNote}>
              <Ionicons name="walk-outline" size={18} color={colors.brandDark} />
              <Text style={s.payText}>
                {t('pickupOnly')} · {t('pickupNote')}
              </Text>
            </View>
          </View>
        </ScrollView>
      )}

      {lines.length > 0 && (
        <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
          {error && <Banner tone="error" text={error} />}
          {shop && !shop.is_open && <Banner tone="warn" text={t('shopClosedBanner')} />}
          <Btn
            title={place.isPending ? t('placingOrder') : `${t('placeOrder')} · ${money(total)}`}
            icon="bag-check-outline"
            onPress={submit}
            loading={place.isPending}
            disabled={!shop?.is_open}
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const s = themed(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  poster: { fontSize: 26, fontWeight: '900', color: '#FFFFFF', textShadowColor: '#3D2600', textShadowOffset: { width: 2, height: 3 }, textShadowRadius: 0.5 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, paddingHorizontal: 14, shadowColor: '#3D2600', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  lineSep: { borderTopWidth: 1, borderTopColor: colors.line },
  lineName: { fontSize: 15, fontWeight: '700', color: colors.ink },
  linePrice: { fontSize: 14, fontWeight: '700', color: colors.brandDark },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  total: { fontSize: 22, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 },
  savedNote: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: 12, backgroundColor: '#7C3AED' },
  savedText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  payNote: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.brandSoft, padding: 12, borderRadius: 12 },
  payText: { flex: 1, color: colors.brandDark, fontWeight: '600', fontSize: 13 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FFF4CF' },
  done: { flex: 1, backgroundColor: '#F9BC3A', alignItems: 'center' },
  check: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.open, alignItems: 'center', justifyContent: 'center' },
  codeCard: { alignItems: 'center', gap: 6, backgroundColor: colors.card, borderRadius: 24, paddingVertical: 20, paddingHorizontal: 28, borderWidth: 3, borderColor: '#FFE14D', marginTop: 6 },
  code: { fontSize: 44, fontWeight: '800', color: colors.ink, letterSpacing: 10 },
  pickupCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, marginHorizontal: 20, alignSelf: 'stretch' },
  pickupShop: { fontSize: 16, fontWeight: '800', color: colors.ink },
}));
