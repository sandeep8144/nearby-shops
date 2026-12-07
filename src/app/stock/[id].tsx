import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useWindowDimensions, ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Btn, IconBtn, Tap, Thumb } from '@/components/kit';
import { pName } from '@/components/owner/ProductBits';
import { bigUnit, margin, round3, stockLabel, stockTone, TONE } from '@/components/owner/StockBits';
import { useToast } from '@/components/Toast';
import { haptic, type IconName } from '@/components/ui';
import { useAdjustStock, useMyShop, useSetLowStock, useStock, useStockMoves, useStopCounting } from '@/lib/api/hooks';
import type { StockMove, StockMoveKind, StockRow } from '@/lib/api/types';
import { errorKey } from '@/lib/auth';
import { baseUnitOf, formatBaseQty, money, packLabel } from '@/lib/format';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

type Action = 'counter_sale' | 'waste' | 'correction' | 'low';

const MOVE: Record<StockMoveKind, { icon: IconName; color: string }> = {
  purchase: { icon: 'cart', color: '#15803D' },
  sale: { icon: 'bag-handle', color: '#2563EB' },
  counter_sale: { icon: 'storefront', color: '#7C3AED' },
  waste: { icon: 'trash', color: '#B45309' },
  correction: { icon: 'create', color: '#475569' },
  return: { icon: 'arrow-undo', color: '#0891B2' },
};

/** One product's stock: what's left, what it cost, quick changes and the full history. */
export default function ProductStock() {
  const { t, lang } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const shop = useMyShop().data;
  const stock = useStock();
  const moves = useStockMoves(id);
  const stop = useStopCounting();
  const [action, setAction] = useState<Action | null>(null);
  const p = stock.data?.find((x) => x.id === id);

  if (!shop || !p) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF8EB' }}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }
  const tone = stockTone(p);
  const m = margin(p);
  const counted = p.stock_qty !== null;

  const confirmStop = () => {
    const go = () => stop.mutate(p.id);
    if (Platform.OS === 'web') return go();
    Alert.alert(t('stopCounting'), t('stopCountingSub'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('stopCounting'), style: 'destructive', onPress: go },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#EEF8EB' }}>
      <View style={[s.top, { paddingTop: insets.top + 10 }]}>
        <IconBtn icon="arrow-back" onPress={() => router.back()} />
        <Text style={s.topTitle} numberOfLines={1}>
          {pName(p, lang)}
        </Text>
        <IconBtn icon="create-outline" onPress={() => router.push({ pathname: '/product-form', params: { id: p.id } })} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
        <Animated.View entering={FadeInDown.duration(260)} style={s.hero}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Thumb uri={p.image_url} category={shop.category} size={60} radius={14} />
            <View style={{ flex: 1 }}>
              <Text style={s.heroLabel}>{t('stockLeft')}</Text>
              <Text style={[s.heroQty, { color: TONE[tone].fg }]}>{stockLabel(p, t) ?? t('notCounted')}</Text>
              <View style={[s.tonePill, { backgroundColor: TONE[tone].bg }]}>
                <Text style={[s.toneText, { color: TONE[tone].fg }]}>
                  {tone === 'none' ? t('notCountedSub') : tone === 'out' ? t('outOfStockCustomers') : tone === 'low' ? t('runningLow') : t('inStock')}
                </Text>
              </View>
            </View>
          </View>
          <View style={s.facts}>
            <Fact label={t('youSellAt')} value={`${money(p.price)} / ${packLabel(p.unit_qty, p.unit, t)}`} />
            <Fact label={t('buyingCost')} value={m ? `${money(m.cost)} / ${packLabel(p.unit_qty, p.unit, t)}` : '—'} />
            <Fact
              label={m && m.profit < 0 ? t('loss') : t('profit')}
              value={m ? `${money(Math.abs(m.profit))} (${m.pct}%)` : '—'}
              color={m ? (m.profit >= 0 ? '#15803D' : '#B91C1C') : undefined}
            />
            <Fact label={t('soldLast7')} value={p.sold_7d ? formatBaseQty(round3(p.sold_7d), p.unit, t) : '0'} />
          </View>
        </Animated.View>

        <Btn title={t('addPurchase')} icon="cart" onPress={() => router.push({ pathname: '/stock-purchase', params: { product_id: p.id } })} />
        <View style={s.actions}>
          <ActionBtn icon="storefront" color="#7C3AED" label={t('soldAtCounter')} onPress={() => setAction('counter_sale')} />
          <ActionBtn icon="trash" color="#B45309" label={t('brokenDamaged')} onPress={() => setAction('waste')} />
          <ActionBtn icon="create" color="#475569" label={t('recount')} onPress={() => setAction('correction')} />
          <ActionBtn icon="notifications" color="#0891B2" label={t('lowStockAlert')} onPress={() => setAction('low')} />
        </View>
        {counted && (
          <Tap onPress={confirmStop} haptics={false} style={{ alignSelf: 'center', padding: 4 }}>
            <Text style={s.stopText}>{t('stopCounting')}</Text>
          </Tap>
        )}

        <View style={s.card}>
          <Text style={s.cardTitle}>{t('stockHistory')}</Text>
          {moves.isPending ? (
            <ActivityIndicator color={colors.brand} />
          ) : (moves.data ?? []).length === 0 ? (
            <Text style={s.muted}>{t('noStockHistory')}</Text>
          ) : (
            (moves.data ?? []).map((mv, i) => <MoveLine key={mv.id} mv={mv} p={p} first={i === 0} />)
          )}
        </View>
      </ScrollView>
      <AdjustSheet p={p} action={action} onClose={() => setAction(null)} />
    </View>
  );
}

function Fact({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={s.fact}>
      <Text style={s.factLabel}>{label}</Text>
      <Text style={[s.factValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

function ActionBtn({ icon, color, label, onPress }: { icon: IconName; color: string; label: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={s.action}>
      <View style={[s.actionIcon, { backgroundColor: color }]}>
        <Ionicons name={icon} size={20} color="#fff" />
      </View>
      <Text style={s.actionText} numberOfLines={2}>
        {label}
      </Text>
    </Tap>
  );
}

function MoveLine({ mv, p, first }: { mv: StockMove; p: StockRow; first: boolean }) {
  const { t } = useApp();
  const k = MOVE[mv.kind];
  const qty = formatBaseQty(round3(Math.abs(mv.qty)), p.unit, t);
  const when = new Date(mv.created_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  let title = '';
  if (mv.kind === 'purchase') {
    title = mv.pack_name && mv.packs ? t('moveBoughtPacks', { packs: round3(mv.packs), pack: mv.pack_name, qty }) : t('moveBought', { qty });
  } else if (mv.kind === 'sale') title = t('moveOrder', { code: mv.order_code ?? '' });
  else if (mv.kind === 'return') title = t('moveReturned', { code: mv.order_code ?? '' });
  else if (mv.kind === 'counter_sale') title = t('soldAtCounter');
  else if (mv.kind === 'waste') title = mv.note === 'broken on arrival' ? t('brokenOnArrival') : t('brokenDamaged');
  else title = t('recount');
  const detail = [
    mv.kind === 'purchase' && mv.amount !== null ? `${money(mv.amount)}${mv.supplier ? ` · ${mv.supplier}` : ''}` : null,
    mv.kind === 'counter_sale' && mv.amount !== null ? money(mv.amount) : null,
    mv.kind === 'waste' && mv.unit_cost !== null ? `${t('loss')} ${money(mv.unit_cost * Math.abs(mv.qty))}` : null,
    when,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={[s.move, !first && s.moveSep]}>
      <View style={[s.moveIcon, { backgroundColor: k.color }]}>
        <Ionicons name={k.icon} size={15} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.moveTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={s.muted} numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <Text style={[s.moveQty, { color: mv.qty >= 0 ? '#15803D' : '#B91C1C' }]}>
        {mv.qty >= 0 ? '+' : '−'}
        {qty}
      </Text>
    </View>
  );
}

/** Bottom sheet for counter sale / broken / recount / low-stock alert. */
function AdjustSheet({ p, action, onClose }: { p: StockRow; action: Action | null; onClose: () => void }) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const toast = useToast();
  const adjust = useAdjustStock();
  const low = useSetLowStock();
  const measured = baseUnitOf(p.unit) === 'g' || baseUnitOf(p.unit) === 'ml';
  const bu = bigUnit(p.unit);
  const [big, setBig] = useState(true);
  const [qty, setQty] = useState('');
  const [amount, setAmount] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (!action) return null;

  const factor = measured && big ? bu.factor : 1;
  const unitText = measured ? (big ? bu.label : baseUnitOf(p.unit)) : packLabel(1, p.unit, t).replace(/^1 /, '');
  const n = parseFloat(qty.replace(',', '.'));
  const close = () => {
    setQty('');
    setAmount('');
    setErr(null);
    onClose();
  };
  const titles: Record<Action, string> = {
    counter_sale: t('soldAtCounter'),
    waste: t('brokenDamaged'),
    correction: t('recount'),
    low: t('lowStockAlert'),
  };
  const subs: Record<Action, string> = {
    counter_sale: t('soldAtCounterSub'),
    waste: t('brokenDamagedSub'),
    correction: t('recountSub'),
    low: t('lowStockAlertSub'),
  };
  // Counter sale: suggest the money from the selling price.
  const suggested = action === 'counter_sale' && n > 0 ? Math.round(((n * factor) / (p.unit_qty * (p.unit === 'kg' || p.unit === 'l' ? 1000 : 1))) * p.price * 100) / 100 : null;

  const go = async () => {
    if (!(n >= 0) || Number.isNaN(n) || (action !== 'correction' && action !== 'low' && n <= 0)) return setErr(t('required'));
    setErr(null);
    try {
      if (action === 'low') await low.mutateAsync({ id: p.id, at: n > 0 ? n * factor : null });
      else
        await adjust.mutateAsync({
          product_id: p.id,
          kind: action,
          qty: n * factor,
          amount: action === 'counter_sale' ? (amount ? parseFloat(amount) : suggested) : null,
        });
      haptic('success');
      toast.show({ title: t('saved'), tone: 'success', icon: 'checkmark-circle' });
      close();
    } catch (e) {
      setErr(t(errorKey(e)));
    }
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={close} statusBarTranslucent>
      <Animated.View entering={FadeIn.duration(150)} style={StyleSheet.absoluteFill}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.5)' }} onPress={close} />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Animated.View entering={SlideInDown.duration(240)} style={[s.sheet, { paddingBottom: insets.bottom + 16, width: screenW }]}>
          <Text style={s.sheetTitle}>{titles[action]}</Text>
          <Text style={s.muted}>{subs[action]}</Text>
          {action !== 'low' && p.stock_qty !== null && (
            <Text style={s.nowText}>
              {t('nowLeft')}: {stockLabel(p, t)}
            </Text>
          )}
          <View style={s.qtyRow}>
            <TextInput
              value={qty}
              onChangeText={(v) => setQty(v.replace(/[^\d.,]/g, ''))}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.faint}
              style={s.qtyInput}
              autoFocus
            />
            {measured ? (
              <Tap onPress={() => setBig(!big)} style={s.unitBtn} haptics={false}>
                <Text style={s.unitText}>{unitText}</Text>
                <Ionicons name="swap-vertical" size={14} color={colors.brandDark} />
              </Tap>
            ) : (
              <Text style={s.unitStatic}>{unitText}</Text>
            )}
          </View>
          {action === 'counter_sale' && (
            <View style={s.qtyRow}>
              <Text style={[s.unitStatic, { fontSize: 18 }]}>₹</Text>
              <TextInput
                value={amount}
                onChangeText={(v) => setAmount(v.replace(/[^\d.]/g, ''))}
                keyboardType="decimal-pad"
                placeholder={suggested !== null ? String(suggested) : t('moneyReceived')}
                placeholderTextColor={colors.faint}
                style={s.qtyInput}
              />
            </View>
          )}
          {err && <Banner tone="error" text={err} />}
          <Btn title={t('save')} icon="checkmark" onPress={go} loading={adjust.isPending || low.isPending} />
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 10 },
  topTitle: { flex: 1, fontSize: 18, fontWeight: '900', color: colors.ink, textAlign: 'center' },
  hero: { backgroundColor: '#fff', borderRadius: 24, padding: 16, gap: 14, borderWidth: 1, borderColor: '#DCEFD9' },
  heroLabel: { fontSize: 12, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  heroQty: { fontSize: 30, fontWeight: '900', letterSpacing: -0.5 },
  tonePill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, marginTop: 2 },
  toneText: { fontSize: 11.5, fontWeight: '800' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { width: '48.5%', backgroundColor: '#F6FBF5', borderRadius: 14, padding: 10, gap: 2 },
  factLabel: { fontSize: 11, fontWeight: '700', color: colors.muted },
  factValue: { fontSize: 15, fontWeight: '900', color: colors.ink },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 18, paddingVertical: 12, paddingHorizontal: 4, borderWidth: 1, borderColor: '#DCEFD9' },
  actionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 11.5, fontWeight: '800', color: colors.inkSoft, textAlign: 'center' },
  stopText: { fontSize: 12.5, fontWeight: '700', color: colors.muted, textDecorationLine: 'underline' },
  card: { backgroundColor: '#fff', borderRadius: 20, padding: 14, gap: 6, borderWidth: 1, borderColor: '#DCEFD9' },
  cardTitle: { fontSize: 16, fontWeight: '900', color: colors.ink, marginBottom: 4 },
  muted: { fontSize: 12.5, color: colors.muted, fontWeight: '600', lineHeight: 17 },
  move: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  moveSep: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  moveIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  moveTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  moveQty: { fontSize: 14.5, fontWeight: '900' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 10 },
  sheetTitle: { fontSize: 20, fontWeight: '900', color: colors.ink },
  nowText: { fontSize: 13.5, fontWeight: '800', color: colors.brandDark },
  qtyRow: { flexDirection: 'row', alignItems: 'center', height: 56, borderRadius: 16, borderWidth: 1.5, borderColor: '#CFE7D2', backgroundColor: '#FAFFFA', paddingHorizontal: 8, gap: 6 },
  qtyInput: { flex: 1, minWidth: 0, width: 10, fontSize: 22, fontWeight: '900', color: colors.ink, height: 52, paddingHorizontal: 6 },
  unitBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 12, height: 38, borderRadius: 12, backgroundColor: '#E3F4E6' },
  unitText: { fontSize: 15, fontWeight: '900', color: colors.brandDark },
  unitStatic: { fontSize: 15, fontWeight: '800', color: colors.muted, paddingHorizontal: 8 },
});
