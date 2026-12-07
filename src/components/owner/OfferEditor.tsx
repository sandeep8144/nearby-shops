import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { money } from '@/lib/format';
import { type Offer, priceWithOffer, unitKind } from '@/lib/offers';
import type { Unit } from '@/lib/types';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import { Tap, TextField, type } from '../kit';
import { OfferBadge } from '../OfferBadge';

type Kind = 'none' | Offer['type'];

const DEFAULTS: Record<Exclude<Offer['type'], 'bulk'>, Offer> = {
  percent: { type: 'percent', percent: 10 },
  bogo: { type: 'bogo', buy: 1, get: 1 },
  qty_off: { type: 'qty_off', min_qty: 12, amount: 5 },
};

/** Units the minimum can be written in, for a product sold in `unit`. */
const unitChoices = (unit: Unit): Unit[] => (unitKind(unit) === 'g' ? ['kg', 'g'] : unitKind(unit) === 'ml' ? ['l', 'ml'] : [unit]);
const bulkDefault = (unit: Unit): Offer =>
  unitKind(unit) === 'g'
    ? { type: 'bulk', min: 5, unit: 'kg', off: 'percent', value: 2 }
    : unitKind(unit) === 'ml'
      ? { type: 'bulk', min: 2, unit: 'l', off: 'percent', value: 2 }
      : { type: 'bulk', min: 10, unit, off: 'percent', value: 2 };
const factor = (u: Unit) => (u === 'kg' || u === 'l' ? 1000 : 1);
const unitText = (u: Unit) => (u === 'l' ? 'L' : u);

const num = (v: string) => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/**
 * Lets a shop owner put an offer on a product: % off, buy X get Y free, or ₹ off when buying
 * a quantity. Shows the badge and an example price exactly as customers will see them.
 */
export function OfferEditor({
  value,
  onChange,
  price,
  unit = 'pc',
  unitQty = 1,
}: {
  value: Offer | null;
  onChange: (o: Offer | null) => void;
  price: number;
  /** How the product is sold (e.g. 1 kg), for "buy more, save" offers. */
  unit?: Unit;
  unitQty?: number;
}) {
  const { t } = useApp();
  const kind: Kind = value?.type ?? 'none';
  const kinds: { id: Kind; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
    { id: 'none', label: t('offerNone'), icon: 'close-circle-outline' },
    { id: 'percent', label: t('offerTypePercent'), icon: 'pricetag-outline' },
    { id: 'bogo', label: t('offerTypeBogo'), icon: 'gift-outline' },
    { id: 'qty_off', label: t('offerTypeQty'), icon: 'layers-outline' },
    { id: 'bulk', label: t('offerTypeBulk'), icon: 'scale-outline' },
  ];
  const pack = { unit, unit_qty: unitQty > 0 ? unitQty : 1 };

  const set = (patch: Partial<Record<string, number | string | null>>) => onChange({ ...(value as Offer), ...patch } as Offer);

  // Example: what a customer pays for a typical basket under this offer.
  const examplePacks = !value
    ? 1
    : value.type === 'bogo'
      ? value.buy + value.get
      : value.type === 'qty_off'
        ? value.min_qty
        : value.type === 'bulk'
          ? (value.min * factor(value.unit)) / (pack.unit_qty * factor(unit))
          : 1;
  const ex = price > 0 && value ? priceWithOffer(price, examplePacks, value, pack) : null;
  const exQty = value?.type === 'bulk' ? `${value.min} ${unitText(value.unit)}` : null;

  return (
    <View style={{ gap: 12 }}>
      <View style={s.kinds}>
        {kinds.map((k) => {
          const on = k.id === kind;
          return (
            <Tap key={k.id} onPress={() => onChange(k.id === 'none' ? null : value?.type === k.id ? value : k.id === 'bulk' ? bulkDefault(unit) : DEFAULTS[k.id])} style={[s.kind, on && s.kindOn]}>
              <Ionicons name={k.icon} size={16} color={on ? '#fff' : colors.inkSoft} />
              <Text style={[s.kindText, on && { color: '#fff' }]} numberOfLines={1}>
                {k.label}
              </Text>
            </Tap>
          );
        })}
      </View>

      {value && (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10 }}>
          {value.type === 'percent' && (
            <TextField label={t('offerPercentLabel')} keyboardType="decimal-pad" value={String(value.percent || '')} onChangeText={(v) => set({ percent: Math.min(90, num(v)) })} />
          )}
          {value.type === 'bogo' && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextField containerStyle={{ flex: 1 }} label={t('offerBuy')} keyboardType="number-pad" value={String(value.buy || '')} onChangeText={(v) => set({ buy: Math.round(num(v)) })} />
              <TextField containerStyle={{ flex: 1 }} label={t('offerGet')} keyboardType="number-pad" value={String(value.get || '')} onChangeText={(v) => set({ get: Math.round(num(v)) })} />
            </View>
          )}
          {value.type === 'qty_off' && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextField containerStyle={{ flex: 1 }} label={t('offerMinQty')} keyboardType="number-pad" value={String(value.min_qty || '')} onChangeText={(v) => set({ min_qty: Math.round(num(v)) })} />
              <TextField containerStyle={{ flex: 1 }} label={t('offerAmount')} prefix="₹" keyboardType="decimal-pad" value={String(value.amount || '')} onChangeText={(v) => set({ amount: num(v) })} />
            </View>
          )}
          {value.type === 'bulk' && (
            <View style={{ gap: 10 }}>
              <Text style={type.small}>{t('offerBulkMin')}</Text>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <TextField
                  containerStyle={{ flex: 1 }}
                  keyboardType="decimal-pad"
                  value={String(value.min || '')}
                  onChangeText={(v) => set({ min: num(v) })}
                  accessibilityLabel={t('offerBulkMin')}
                />
                <View style={s.unitRow}>
                  {unitChoices(unit).map((u) => (
                    <Tap key={u} onPress={() => set({ unit: u })} style={[s.unitChip, value.unit === u && s.kindOn]}>
                      <Text style={[s.kindText, value.unit === u && { color: '#fff' }]}>{u === 'pc' || u === 'dozen' || u === 'pack' ? t(`unit_${u}`) : unitText(u)}</Text>
                    </Tap>
                  ))}
                </View>
              </View>
              <Text style={type.small}>{t('offerBulkOff')}</Text>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <View style={s.unitRow}>
                  {(['percent', 'amount'] as const).map((o) => (
                    <Tap key={o} onPress={() => set({ off: o, value: o === 'percent' ? Math.min(90, value.value) : value.value })} style={[s.unitChip, value.off === o && s.kindOn]}>
                      <Text style={[s.kindText, value.off === o && { color: '#fff' }]}>{o === 'percent' ? t('offerOffPercent') : t('offerOffAmount')}</Text>
                    </Tap>
                  ))}
                </View>
                <TextField
                  containerStyle={{ flex: 1 }}
                  prefix={value.off === 'amount' ? '₹' : undefined}
                  keyboardType="decimal-pad"
                  value={String(value.value || '')}
                  onChangeText={(v) => set({ value: value.off === 'percent' ? Math.min(90, num(v)) : num(v) })}
                  accessibilityLabel={t('offerBulkOff')}
                />
              </View>
              {offerValid(value, unit) && exQty && (
                <Text style={s.hint}>
                  {value.off === 'percent' ? t('offerBulkPctHint', { n: value.value, q: exQty }) : t('offerBulkAmtHint', { amount: value.value, q: exQty })}
                </Text>
              )}
            </View>
          )}
          <TextField
            label={t('offerEnds')}
            placeholder="2026-12-31"
            value={value.ends ?? ''}
            onChangeText={(v) => set({ ends: v.trim() || null })}
            autoCapitalize="none"
            maxLength={10}
          />

          {offerValid(value, unit) && (
            <View style={s.preview}>
              <Text style={type.small}>{t('offerPreview')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <OfferBadge offer={value} />
                {ex && ex.saved > 0 && (
                  <Text style={s.example}>
                    {exQty ? t('offerExampleBuy', { q: exQty }) : `${examplePacks} × ${money(price)}`} = <Text style={s.strike}>{money(price * examplePacks)}</Text> {money(ex.total)}
                  </Text>
                )}
              </View>
            </View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

/** Whether the offer's numbers are complete enough to save. */
export function offerValid(o: Offer | null, productUnit?: Unit): boolean {
  if (!o) return true;
  if (o.ends && !/^\d{4}-\d{2}-\d{2}$/.test(o.ends)) return false;
  if (o.type === 'percent') return o.percent >= 1 && o.percent <= 90;
  if (o.type === 'bogo') return o.buy >= 1 && o.get >= 1;
  if (o.type === 'qty_off') return o.min_qty >= 2 && o.amount > 0;
  if (productUnit && unitKind(productUnit) !== unitKind(o.unit)) return false; // e.g. product changed from kg to pieces
  return o.min > 0 && o.value > 0 && (o.off === 'amount' || o.value <= 90);
}

const s = themed(() =>
  StyleSheet.create({
    kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    kind: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 38, borderRadius: 19, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
    kindOn: { backgroundColor: '#7C3AED', borderColor: '#7C3AED' },
    kindText: { fontSize: 13, fontWeight: '700', color: colors.inkSoft },
    preview: { gap: 8, padding: 12, borderRadius: 14, backgroundColor: '#F5F0FF' },
    example: { fontSize: 13, fontWeight: '700', color: colors.ink },
    unitRow: { flexDirection: 'row', gap: 6, paddingTop: 4 },
    unitChip: { paddingHorizontal: 14, height: 44, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
    hint: { fontSize: 13, fontWeight: '700', color: '#6D28D9' },
    strike: { textDecorationLine: 'line-through', color: colors.faint, fontWeight: '600' },
  }),
);
