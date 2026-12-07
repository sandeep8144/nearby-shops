import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Btn, IconBtn, Tap, TextField, Thumb } from '@/components/kit';
import { pName } from '@/components/owner/ProductBits';
import { istToday, stockLabel } from '@/components/owner/StockBits';
import { useToast } from '@/components/Toast';
import { haptic } from '@/components/ui';
import { useMyShop, useRecordPurchase, useStock } from '@/lib/api/hooks';
import type { StockRow } from '@/lib/api/types';
import { errorKey } from '@/lib/auth';
import { baseUnitOf, formatBaseQty, money, packBase, packLabel, unitLabel } from '@/lib/format';
import { normalize } from '@/lib/search';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

type PackKind = 'tray' | 'bag' | 'box' | 'packet' | 'crate' | 'loose';
const PACKS: { id: PackKind; emoji: string }[] = [
  { id: 'loose', emoji: '🧺' },
  { id: 'tray', emoji: '🥚' },
  { id: 'bag', emoji: '🛍️' },
  { id: 'box', emoji: '📦' },
  { id: 'packet', emoji: '🧃' },
  { id: 'crate', emoji: '🧱' },
];

/** Sensible "how many in one pack" for a fresh form. */
function defaultPackSize(kind: PackKind, p: StockRow): string {
  const b = baseUnitOf(p.unit);
  if (kind === 'loose') return '1';
  if (kind === 'tray') return b === 'pc' ? '30' : b === 'dozen' ? '2.5' : '1';
  if (kind === 'bag') return b === 'g' ? '25' : '1';
  if (kind === 'crate') return b === 'pc' ? '24' : b === 'ml' ? '12' : '20';
  if (kind === 'box') return b === 'pc' ? '12' : '1';
  return '1';
}

const num = (v: string) => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const clean = (v: string) => v.replace(/[^\d.,]/g, '');

/**
 * Owner records stock they bought: how it came (tray, bag…), how many, how much is in one,
 * and what they paid. Shows what each piece cost and the profit at today's selling price.
 */
export default function StockPurchase() {
  const { lang } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ product_id?: string }>();
  const shop = useMyShop().data;
  const stock = useStock();
  const [productId, setProductId] = useState<string | null>(params.product_id ?? null);
  const p = stock.data?.find((x) => x.id === productId) ?? null;

  if (!shop) return null;
  if (!p) {
    return (
      <Picker
        rows={stock.data ?? []}
        lang={lang}
        category={shop.category}
        onPick={(id) => setProductId(id)}
        onClose={() => router.back()}
        topInset={insets.top}
      />
    );
  }
  return <PurchaseForm key={p.id} p={p} category={shop.category} onChangeProduct={params.product_id ? undefined : () => setProductId(null)} />;
}

function PurchaseForm({ p, category, onChangeProduct }: { p: StockRow; category: Parameters<typeof Thumb>[0]['category']; onChangeProduct?: () => void }) {
  const { t, lang } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const save = useRecordPurchase();
  const base = baseUnitOf(p.unit);
  const measured = base === 'g' || base === 'ml';
  const [kind, setKind] = useState<PackKind>(base === 'pc' ? 'tray' : measured ? 'bag' : 'loose');
  const [packs, setPacks] = useState('1');
  const [size, setSize] = useState(defaultPackSize(base === 'pc' ? 'tray' : measured ? 'bag' : 'loose', p));
  // Weights / volumes: pack size typed in kg or g (L or ml).
  const [big, setBig] = useState(true);
  const [priceMode, setPriceMode] = useState<'total' | 'each'>('total');
  const [price, setPrice] = useState('');
  const [supplier, setSupplier] = useState('');
  const [broken, setBroken] = useState('');
  const [day, setDay] = useState<0 | -1>(0);
  const [error, setError] = useState<string | null>(null);

  const sizeUnit = measured ? (big ? (base === 'g' ? 'kg' : 'L') : base) : unitLabel(p.unit, t);
  const packSizeBase = num(size) * (measured && big ? 1000 : 1);
  const nPacks = num(packs);
  const qty = nPacks * packSizeBase;
  const total = priceMode === 'total' ? num(price) : num(price) * nPacks;
  // Broken pieces are typed in the same unit as the pack size (pieces, kg/g, L/ml).
  const brokenBase = Math.min(qty, num(broken) * (measured && big ? 1000 : 1));
  const good = qty - brokenBase;
  const unitCost = qty > 0 ? total / qty : 0;
  const costPerSellPack = unitCost * packBase(p);
  // What each good piece really cost once the broken ones are paid for too.
  const realCostPerSellPack = good > 0 ? (total / good) * packBase(p) : costPerSellPack;
  const profitEach = p.price - realCostPerSellPack;
  const ready = qty > 0 && total > 0;
  const after = (p.stock_qty && p.stock_qty > 0 ? p.stock_qty : 0) + good;

  const pickKind = (k: PackKind) => {
    setKind(k);
    setSize(defaultPackSize(k, p));
    if (measured) setBig(true);
  };

  const submit = async () => {
    if (!ready) return setError(t('purchaseNeedsAll'));
    setError(null);
    try {
      await save.mutateAsync({
        product_id: p.id,
        packs: nPacks,
        pack_size: packSizeBase,
        pack_name: kind === 'loose' ? null : t(`pack_${kind}`),
        total_cost: Math.round(total * 100) / 100,
        damaged: brokenBase > 0 ? brokenBase : null,
        supplier: supplier.trim() || null,
        date: istToday(day),
      });
      haptic('success');
      toast.show({ title: t('purchaseSaved'), body: t('stockNow', { qty: formatBaseQty(after, p.unit, t) }), tone: 'success', icon: 'checkmark-circle' });
      router.back();
    } catch (e) {
      setError(t(errorKey(e)));
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#EEF8EB' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[s.top, { paddingTop: insets.top + 10 }]}>
        <IconBtn icon="close" onPress={() => router.back()} />
        <Text style={s.topTitle}>{t('addPurchase')}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        {/* Product */}
        <Animated.View entering={FadeInDown.duration(250)} style={[s.card, s.productRow]}>
          <Thumb uri={p.image_url} category={category} size={54} radius={12} />
          <View style={{ flex: 1 }}>
            <Text style={s.pName} numberOfLines={1}>
              {pName(p, lang)}
            </Text>
            <Text style={s.muted}>
              {t('sellsAt')} {money(p.price)} / {packLabel(p.unit_qty, p.unit, t)} · {stockLabel(p, t) ? `${t('left')}: ${stockLabel(p, t)}` : t('notCounted')}
            </Text>
          </View>
          {onChangeProduct && (
            <Tap onPress={onChangeProduct} haptics={false}>
              <Text style={s.link}>{t('change')}</Text>
            </Tap>
          )}
        </Animated.View>

        {/* How it came */}
        <View style={s.card}>
          <Text style={s.q}>{t('howDidItCome')}</Text>
          <View style={s.chips}>
            {PACKS.map((k) => (
              <Tap key={k.id} onPress={() => pickKind(k.id)} style={[s.chip, kind === k.id && s.chipOn]} haptics={false}>
                <Text style={{ fontSize: 16 }}>{k.emoji}</Text>
                <Text style={[s.chipText, kind === k.id && s.chipTextOn]}>{t(`pack_${k.id}`)}</Text>
              </Tap>
            ))}
          </View>

          <View style={s.twoCols}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={s.label}>{kind === 'loose' ? t('howMuchBought') : t('howManyPacks', { pack: t(`pack_${kind}`) })}</Text>
              <Stepper value={packs} onChange={setPacks} />
            </View>
            {kind !== 'loose' && (
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={s.label}>{t('inOnePack', { pack: t(`pack_${kind}`) })}</Text>
                <View style={s.inputRow}>
                  <TextInput value={size} onChangeText={(v) => setSize(clean(v))} keyboardType="decimal-pad" style={s.input} selectTextOnFocus />
                  {measured ? (
                    <Tap onPress={() => setBig(!big)} style={s.unitBtn} haptics={false}>
                      <Text style={s.unitText}>{sizeUnit}</Text>
                      <Ionicons name="swap-vertical" size={14} color={colors.brandDark} />
                    </Tap>
                  ) : (
                    <Text style={s.unitStatic}>{sizeUnit}</Text>
                  )}
                </View>
              </View>
            )}
            {kind === 'loose' && measured && (
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={s.label}>{t('unit')}</Text>
                <Tap onPress={() => setBig(!big)} style={[s.inputRow, { justifyContent: 'center' }]} haptics={false}>
                  <Text style={s.unitText}>{sizeUnit}</Text>
                  <Ionicons name="swap-vertical" size={14} color={colors.brandDark} />
                </Tap>
              </View>
            )}
          </View>
        </View>

        {/* Price */}
        <View style={s.card}>
          <Text style={s.q}>{t('howMuchPaid')}</Text>
          <View style={s.seg}>
            {(['total', 'each'] as const).map((m) => (
              <Tap key={m} onPress={() => setPriceMode(m)} style={[s.segItem, priceMode === m && s.segOn]} haptics={false}>
                <Text style={[s.segText, priceMode === m && s.segTextOn]}>
                  {m === 'total' ? t('totalPaid') : kind === 'loose' ? t('perUnit', { unit: sizeUnit }) : t('perPack', { pack: t(`pack_${kind}`) })}
                </Text>
              </Tap>
            ))}
          </View>
          <TextField prefix="₹" value={price} onChangeText={(v) => setPrice(clean(v))} keyboardType="decimal-pad" placeholder="0" />
          <View style={s.brokenBox}>
            <Text style={{ fontSize: 22 }}>🥚</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>{t('brokenOnArrival')}</Text>
              <Text style={s.muted}>{t('brokenOnArrivalSub')}</Text>
            </View>
            <View style={[s.inputRow, { width: 110, height: 46 }]}>
              <TextInput value={broken} onChangeText={(v) => setBroken(clean(v))} keyboardType="decimal-pad" style={[s.input, { fontSize: 16, textAlign: 'center' }]} placeholder="0" placeholderTextColor={colors.faint} selectTextOnFocus />
              <Text style={s.unitStatic}>{sizeUnit}</Text>
            </View>
          </View>
          <TextField label={t('supplierOptional')} value={supplier} onChangeText={setSupplier} placeholder={t('supplierPh')} icon="business-outline" />
          <View style={s.chips}>
            {([0, -1] as const).map((d) => (
              <Tap key={d} onPress={() => setDay(d)} style={[s.chip, day === d && s.chipOn]} haptics={false}>
                <Ionicons name="calendar-outline" size={14} color={day === d ? '#fff' : colors.inkSoft} />
                <Text style={[s.chipText, day === d && s.chipTextOn]}>{d === 0 ? t('today') : t('yesterday')}</Text>
              </Tap>
            ))}
          </View>
        </View>

        {/* What it works out to */}
        {ready && (
          <Animated.View entering={FadeIn.duration(200)} style={s.sum}>
            <Row label={t('youGet')} value={formatBaseQty(Math.round(qty * 1000) / 1000, p.unit, t)} strong />
            {brokenBase > 0 && (
              <>
                <Row label={t('brokenLess')} value={`− ${formatBaseQty(Math.round(brokenBase * 1000) / 1000, p.unit, t)}`} tone="#FECACA" />
                <Row label={t('goodToSell')} value={formatBaseQty(Math.round(good * 1000) / 1000, p.unit, t)} strong />
              </>
            )}
            <Row label={t('totalCost')} value={money(total)} />
            <Row label={t('costPer', { unit: packLabel(p.unit_qty, p.unit, t) })} value={money(realCostPerSellPack)} />
            <Row label={t('youSellAt')} value={money(p.price)} />
            <View style={s.sumLine} />
            <Row
              label={profitEach >= 0 ? t('profitPer', { unit: packLabel(p.unit_qty, p.unit, t) }) : t('lossPer', { unit: packLabel(p.unit_qty, p.unit, t) })}
              value={`${money(Math.abs(profitEach))}${p.price > 0 ? `  (${Math.round((profitEach / p.price) * 100)}%)` : ''}`}
              tone={profitEach >= 0 ? '#BBF7D0' : '#FECACA'}
              strong
            />
            <Text style={s.sumNote}>
              {p.stock_qty === null ? t('countingStarts', { qty: formatBaseQty(after, p.unit, t) }) : t('stockWillBe', { qty: formatBaseQty(after, p.unit, t) })}
            </Text>
          </Animated.View>
        )}
        {error && <Banner tone="error" text={error} />}
      </ScrollView>
      <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Btn title={t('savePurchase')} icon="checkmark" onPress={submit} loading={save.isPending} disabled={!ready} />
      </View>
    </KeyboardAvoidingView>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) {
  return (
    <View style={s.sumRow}>
      <Text style={[s.sumLabel, strong && { fontWeight: '900' }]}>{label}</Text>
      <Text style={[s.sumValue, strong && { fontSize: 17 }, tone ? { color: tone } : null]}>{value}</Text>
    </View>
  );
}

function Stepper({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const n = num(value);
  return (
    <View style={s.inputRow}>
      <Tap onPress={() => onChange(String(Math.max(1, Math.ceil(n) - 1)))} style={s.stepBtn}>
        <Ionicons name="remove" size={18} color={colors.brandDark} />
      </Tap>
      <TextInput value={value} onChangeText={(v) => onChange(clean(v))} keyboardType="decimal-pad" style={[s.input, { textAlign: 'center' }]} selectTextOnFocus />
      <Tap onPress={() => onChange(String(Math.floor(n) + 1))} style={s.stepBtn}>
        <Ionicons name="add" size={18} color={colors.brandDark} />
      </Tap>
    </View>
  );
}

function Picker({
  rows,
  lang,
  category,
  onPick,
  onClose,
  topInset,
}: {
  rows: StockRow[];
  lang: ReturnType<typeof useApp>['lang'];
  category: Parameters<typeof Thumb>[0]['category'];
  onPick: (id: string) => void;
  onClose: () => void;
  topInset: number;
}) {
  const { t } = useApp();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const nq = normalize(q);
    return rows.filter((p) => !nq || normalize(Object.values(p.names).join(' ')).includes(nq));
  }, [rows, q]);
  return (
    <View style={{ flex: 1, backgroundColor: '#EEF8EB' }}>
      <View style={[s.top, { paddingTop: topInset + 10 }]}>
        <IconBtn icon="close" onPress={onClose} />
        <Text style={s.topTitle}>{t('whatDidYouBuy')}</Text>
        <View style={{ width: 40 }} />
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <View style={s.search}>
          <Ionicons name="search" size={18} color={colors.faint} />
          <TextInput value={q} onChangeText={setQ} placeholder={t('searchProducts')} placeholderTextColor={colors.faint} style={{ flex: 1, fontSize: 15, color: colors.ink }} autoFocus={Platform.OS === 'web'} />
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <View style={[s.card, { paddingVertical: 4 }]}>
          {list.map((p, i) => (
            <Tap key={p.id} onPress={() => onPick(p.id)} style={[s.productRow, { paddingVertical: 10 }, i > 0 && { borderTopWidth: 1, borderTopColor: '#F1F5F9' }]} haptics={false}>
              <Thumb uri={p.image_url} category={category} size={44} radius={10} />
              <View style={{ flex: 1 }}>
                <Text style={s.pName} numberOfLines={1}>
                  {pName(p, lang)}
                </Text>
                <Text style={s.muted}>{stockLabel(p, t) ? `${t('left')}: ${stockLabel(p, t)}` : t('notCounted')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Tap>
          ))}
          {list.length === 0 && <Text style={[s.muted, { padding: 16, textAlign: 'center' }]}>{t('nothingHere')}</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  topTitle: { fontSize: 18, fontWeight: '900', color: colors.ink },
  card: { backgroundColor: '#fff', borderRadius: 20, padding: 14, gap: 12, borderWidth: 1, borderColor: '#DCEFD9' },
  productRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pName: { fontSize: 16, fontWeight: '900', color: colors.ink },
  muted: { fontSize: 12.5, color: colors.muted, fontWeight: '600' },
  link: { fontSize: 13.5, fontWeight: '800', color: colors.brand },
  q: { fontSize: 15.5, fontWeight: '900', color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 38, borderRadius: 19, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
  chipOn: { backgroundColor: '#0B7A3B', borderColor: '#0B7A3B' },
  chipText: { fontSize: 13.5, fontWeight: '700', color: colors.inkSoft },
  chipTextOn: { color: '#fff' },
  twoCols: { flexDirection: 'row', gap: 12 },
  label: { fontSize: 12.5, fontWeight: '800', color: colors.inkSoft },
  inputRow: { flexDirection: 'row', alignItems: 'center', height: 50, borderRadius: 14, borderWidth: 1.5, borderColor: '#CFE7D2', backgroundColor: '#FAFFFA', paddingHorizontal: 6, gap: 4 },
  input: { flex: 1, minWidth: 30, fontSize: 18, fontWeight: '800', color: colors.ink, paddingHorizontal: 6, height: 46 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#E3F4E6', alignItems: 'center', justifyContent: 'center' },
  unitBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 10, height: 34, borderRadius: 10, backgroundColor: '#E3F4E6' },
  unitText: { fontSize: 14, fontWeight: '900', color: colors.brandDark },
  unitStatic: { fontSize: 14, fontWeight: '800', color: colors.muted, paddingHorizontal: 8 },
  seg: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: 14, padding: 4, gap: 4 },
  segItem: { flex: 1, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segOn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#CFE7D2' },
  segText: { fontSize: 13, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  segTextOn: { color: colors.brandDark, fontWeight: '900' },
  sum: { backgroundColor: '#0B5D2E', borderRadius: 22, padding: 16, gap: 8 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  sumLabel: { flex: 1, color: 'rgba(255,255,255,0.85)', fontSize: 13.5, fontWeight: '700' },
  sumValue: { color: '#fff', fontSize: 15, fontWeight: '900' },
  sumLine: { height: 1, backgroundColor: 'rgba(255,255,255,0.2)', marginVertical: 2 },
  sumNote: { color: '#FFE14D', fontSize: 12.5, fontWeight: '800', marginTop: 2 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#fff' },
  brokenBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FED7AA' },
  footer: { paddingHorizontal: 16, paddingTop: 10, backgroundColor: '#EEF8EB', borderTopWidth: 1, borderTopColor: '#DCEFD9' },
});
