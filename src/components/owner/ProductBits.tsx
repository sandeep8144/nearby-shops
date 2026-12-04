import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ProductRow } from '@/lib/api/types';
import { daysUntil, localName, money, packLabel } from '@/lib/format';
import type { LangCode } from '@/i18n/languages';
import type { StringKey } from '@/i18n/strings';
import { colors, themed } from '@/lib/theme';

type T = (k: StringKey, v?: Record<string, string | number>) => string;

export function pName(p: ProductRow, lang: LangCode) {
  return localName(p.names, lang, p.catalog_key ?? undefined, p.primary_lang);
}

/** The owner's original wording when it differs from the shown language. */
export function pAltName(p: ProductRow, lang: LangCode) {
  const main = pName(p, lang);
  const orig = p.names[p.primary_lang];
  return orig && orig !== main ? orig : undefined;
}

export function priceLine(p: Pick<ProductRow, 'price' | 'unit_qty' | 'unit'>, t: T) {
  return `${money(p.price)} / ${packLabel(p.unit_qty, p.unit, t)}`;
}

export type ExpiryState = { days: number; tone: 'expired' | 'soon' | 'ok' } | null;

export function expiryState(expiry: string | null): ExpiryState {
  const d = daysUntil(expiry ?? undefined);
  if (d === undefined) return null;
  return { days: d, tone: d < 0 ? 'expired' : d <= 3 ? 'soon' : 'ok' };
}

export function ExpiryTag({ expiry, t, compact }: { expiry: string | null; t: T; compact?: boolean }) {
  const st = expiryState(expiry);
  if (!st) return null;
  const tone =
    st.tone === 'expired'
      ? { bg: colors.closedSoft, fg: '#B91C1C' }
      : st.tone === 'soon'
        ? { bg: colors.warnSoft, fg: '#B45309' }
        : { bg: colors.chip, fg: colors.muted };
  if (compact && st.tone === 'ok') return null;
  const label = st.days < 0 ? t('expired') : st.days === 0 ? t('expiresToday') : t('expiresIn', { n: st.days });
  return (
    <View style={[s.tag, { backgroundColor: tone.bg }]}>
      <Ionicons name="time-outline" size={12} color={tone.fg} />
      <Text style={[s.tagText, { color: tone.fg }]}>{label}</Text>
    </View>
  );
}

export function StockTag({ inStock, t }: { inStock: boolean; t: T }) {
  if (inStock) return null;
  return (
    <View style={[s.tag, { backgroundColor: colors.chip }]}>
      <Ionicons name="remove-circle-outline" size={12} color={colors.muted} />
      <Text style={[s.tagText, { color: colors.muted }]}>{t('outOfStock')}</Text>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, alignSelf: 'flex-start' },
  tagText: { fontSize: 12, fontWeight: '600' },
}));
