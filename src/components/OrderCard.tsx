import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { OrderRow } from '@/lib/api/types';
import { formatBaseQty, localName, money } from '@/lib/format';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import { Tap, Thumb, type } from './kit';
import { dateLabel, OrderTimeline } from './OrderTimeline';
import { OrderStatusBadge } from './shared';

export const ACTIVE = ['pending', 'accepted', 'ready'] as const;
export const isActive = (o: OrderRow) => (ACTIVE as readonly string[]).includes(o.status);

/** Order card used by both the customer (history) and the shop owner. */
export function OrderCard({
  order,
  title,
  subtitle,
  avatar,
  onTitlePress,
  rating,
  actions,
  footer,
}: {
  order: OrderRow;
  title: string;
  subtitle?: React.ReactNode;
  avatar?: React.ReactNode;
  onTitlePress?: () => void;
  rating?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { t, lang } = useApp();
  const live = isActive(order);
  return (
    <View style={[s.card, order.status === 'ready' && s.ready]}>
      <View style={s.head}>
        {avatar}
        <Tap onPress={onTitlePress} disabled={!onTitlePress} haptics={false} style={{ flex: 1, gap: 2 }}>
          <Text style={type.heading} numberOfLines={1}>
            {title}
          </Text>
          <Text style={type.small}>
            {dateLabel(order.created_at)} · #{order.code}
          </Text>
          {subtitle}
        </Tap>
        <OrderStatusBadge status={order.status} />
      </View>

      {live && (
        <View style={s.codeRow}>
          <View>
            <Text style={s.codeLabel}>{t('pickupCode')}</Text>
            <Text style={s.codeHint}>{t('orderPlacedSub', { code: order.code })}</Text>
          </View>
          <Text style={s.code}>{order.code}</Text>
        </View>
      )}

      <OrderTimeline order={order} />

      <View style={s.items}>
        {order.items.map((it) => (
          <View key={it.product_id} style={s.item}>
            <Thumb uri={it.image_url} size={36} radius={9} />
            <View style={{ flex: 1 }}>
              <Text style={s.itemName} numberOfLines={1}>
                {localName(it.names, lang, it.catalog_key ?? undefined, it.primary_lang)}
              </Text>
              <Text style={s.itemQty}>
                {formatBaseQty(it.base_qty, it.unit, t)} × {money(it.price)}/{it.unit_qty}
                {it.unit}
              </Text>
            </View>
            <Text style={s.itemPrice}>{money(it.line_total)}</Text>
          </View>
        ))}
        {order.note ? (
          <View style={s.note}>
            <Ionicons name="chatbubble-ellipses-outline" size={14} color={colors.muted} />
            <Text style={[type.small, { flex: 1, fontStyle: 'italic' }]}>{order.note}</Text>
          </View>
        ) : null}
        <View style={[s.item, s.totalRow]}>
          <Text style={[s.itemName, { fontWeight: '800', flex: 1 }]}>{t('total')}</Text>
          <Text style={s.total}>{money(order.total)}</Text>
        </View>
      </View>

      {rating}
      {actions ? <View style={s.actions}>{actions}</View> : null}
      {footer}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 14 },
  ready: { borderColor: colors.open, borderWidth: 1.5 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: colors.brandSoft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  codeLabel: { fontSize: 13, fontWeight: '800', color: colors.brandDark },
  codeHint: { fontSize: 11, color: colors.brandDark, opacity: 0.8, maxWidth: 200 },
  code: { fontSize: 28, fontWeight: '800', color: colors.brandDark, letterSpacing: 6 },
  items: { backgroundColor: colors.bg, borderRadius: 14, padding: 10, gap: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemName: { fontSize: 14, fontWeight: '700', color: colors.ink },
  itemQty: { fontSize: 12, fontWeight: '600', color: colors.muted },
  itemPrice: { fontSize: 14, fontWeight: '800', color: colors.ink },
  note: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  total: { fontSize: 18, fontWeight: '800', color: colors.ink },
  actions: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
});
