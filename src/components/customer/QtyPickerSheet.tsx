import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { useWindowDimensions, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Btn, Tap } from '@/components/kit';
import type { ProductRow } from '@/lib/api/types';
import { baseUnitOf, formatBaseQty, lineSaved, lineTotal, money, packBase, packLabel } from '@/lib/format';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

/** Quick amounts in base units (grams, ml, or pieces / packs). */
function quickAmounts(p: ProductRow): number[] {
  const b = baseUnitOf(p.unit);
  if (b === 'g') return [50, 100, 200, 250, 500, 750, 1000, 2000, 5000];
  if (b === 'ml') return [100, 200, 250, 500, 1000, 2000, 5000];
  const one = packBase(p);
  return [1, 2, 3, 5, 6, 10, 12, 20, 30].map((n) => n * one);
}

/**
 * Customer picks exactly how much they want: 50 g, 100 g, 2 kg, 30 pieces… or types any amount.
 * The price updates as they choose. `max` = what the shop has left (if it counts stock).
 */
export function QtyPickerSheet({
  product: p,
  name,
  current,
  max,
  onClose,
  onPick,
}: {
  product: ProductRow | null;
  name: string;
  current: number;
  max: number | null;
  onClose: () => void;
  onPick: (baseQty: number) => void;
}) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const [qty, setQty] = useState(current);
  const [typed, setTyped] = useState('');
  const [big, setBig] = useState(true);
  if (!p) return null;

  const b = baseUnitOf(p.unit);
  const measured = b === 'g' || b === 'ml';
  const bigLabel = b === 'g' ? 'kg' : 'L';
  const factor = measured ? (big ? 1000 : 1) : packBase(p);
  const typedUnit = measured ? (big ? bigLabel : b) : packLabel(p.unit_qty, p.unit, t);
  const chips = quickAmounts(p).filter((q) => max === null || q <= max);
  const tooMuch = max !== null && qty > max;

  const fromTyped = (v: string) => {
    const clean = v.replace(/[^\d.]/g, '');
    setTyped(clean);
    const n = parseFloat(clean);
    setQty(Number.isFinite(n) && n > 0 ? Math.round(n * factor * 1000) / 1000 : 0);
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View entering={FadeIn.duration(150)} style={StyleSheet.absoluteFill}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.5)' }} onPress={onClose} />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Animated.View entering={SlideInDown.duration(240)} style={[s.sheet, { paddingBottom: insets.bottom + 16, width: screenW }]}>
          <View style={s.head}>
            <View style={{ flex: 1 }}>
              <Text style={s.title} numberOfLines={1}>
                {name}
              </Text>
              <Text style={s.sub}>
                {money(p.price)} / {packLabel(p.unit_qty, p.unit, t)}
                {max !== null ? ` · ${t('onlyLeft', { qty: formatBaseQty(max, p.unit, t) })}` : ''}
              </Text>
            </View>
            <Tap onPress={onClose} haptics={false} style={{ padding: 6 }} accessibilityLabel="close">
              <Ionicons name="close" size={22} color={colors.muted} />
            </Tap>
          </View>

          <Text style={s.label}>{t('howMuchDoYouWant')}</Text>
          <View style={s.chips}>
            {chips.map((c) => (
              <Tap
                key={c}
                onPress={() => {
                  setQty(c);
                  setTyped('');
                }}
                style={[s.chip, qty === c && s.chipOn]}
                haptics={false}
              >
                <Text style={[s.chipText, qty === c && s.chipTextOn]}>{formatBaseQty(c, p.unit, t)}</Text>
              </Tap>
            ))}
          </View>

          <Text style={s.label}>{t('orTypeAmount')}</Text>
          <View style={s.inputRow}>
            <TextInput value={typed} onChangeText={fromTyped} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.faint} style={s.input} />
            {measured ? (
              <Tap
                onPress={() => {
                  const nb = !big;
                  setBig(nb);
                  const n = parseFloat(typed);
                  if (Number.isFinite(n) && n > 0) setQty(Math.round(n * (nb ? 1000 : 1) * 1000) / 1000);
                }}
                style={s.unitBtn}
                haptics={false}
              >
                <Text style={s.unitText}>{typedUnit}</Text>
                <Ionicons name="swap-vertical" size={14} color="#9A3412" />
              </Tap>
            ) : (
              <Text style={s.unitStatic}>× {typedUnit}</Text>
            )}
          </View>

          <View style={s.total}>
            <View style={{ flex: 1 }}>
              <Text style={s.totalQty}>{qty > 0 ? formatBaseQty(qty, p.unit, t) : '—'}</Text>
              {qty > 0 && lineSaved(p, qty) > 0 && <Text style={s.saved}>{t('youSave', { amount: money(lineSaved(p, qty)) })}</Text>}
            </View>
            <Text style={s.totalPrice}>{qty > 0 ? money(lineTotal(p, qty)) : ''}</Text>
          </View>
          {tooMuch && <Text style={s.err}>{t('onlyLeft', { qty: formatBaseQty(max ?? 0, p.unit, t) })}</Text>}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            {current > 0 && (
              <Btn
                title={t('remove')}
                icon="trash-outline"
                variant="danger"
                size="md"
                style={{ flex: 1 }}
                onPress={() => {
                  onPick(0);
                  onClose();
                }}
              />
            )}
            <Btn
              title={current > 0 ? t('update') : t('addToCart')}
              icon="bag-add"
              size="md"
              style={{ flex: 2 }}
              disabled={!(qty > 0) || tooMuch}
              onPress={() => {
                onPick(qty);
                onClose();
              }}
            />
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: '900', color: colors.ink },
  sub: { fontSize: 13, fontWeight: '700', color: colors.muted },
  label: { fontSize: 13, fontWeight: '800', color: colors.inkSoft, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, height: 40, borderRadius: 20, justifyContent: 'center', backgroundColor: '#FFF7ED', borderWidth: 1.5, borderColor: '#FED7AA' },
  chipOn: { backgroundColor: '#EA580C', borderColor: '#EA580C' },
  chipText: { fontSize: 14, fontWeight: '800', color: '#9A3412' },
  chipTextOn: { color: '#fff' },
  inputRow: { flexDirection: 'row', alignItems: 'center', height: 54, borderRadius: 16, borderWidth: 1.5, borderColor: '#FED7AA', paddingHorizontal: 8, gap: 6 },
  input: { flex: 1, minWidth: 0, width: 10, fontSize: 20, fontWeight: '900', color: colors.ink, height: 50, paddingHorizontal: 6 },
  unitBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 12, height: 38, borderRadius: 12, backgroundColor: '#FFEDD5' },
  unitText: { fontSize: 15, fontWeight: '900', color: '#9A3412' },
  unitStatic: { fontSize: 14, fontWeight: '800', color: colors.muted, paddingHorizontal: 8 },
  total: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF7ED', borderRadius: 16, padding: 12, marginTop: 4 },
  totalQty: { fontSize: 17, fontWeight: '900', color: colors.ink },
  saved: { fontSize: 12, fontWeight: '800', color: '#15803D' },
  totalPrice: { fontSize: 22, fontWeight: '900', color: '#C2410C' },
  err: { fontSize: 13, fontWeight: '800', color: '#B91C1C' },
});
