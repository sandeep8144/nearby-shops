import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition, ZoomIn } from 'react-native-reanimated';

import { expressWindow, whenText } from '@/lib/timing';
import { customerBillLink } from '@/lib/api/customer';
import { ownerBillLink } from '@/lib/api/owner';
import type { OrderRow, OrderStatus } from '@/lib/api/types';
import { openDownload } from '@/lib/links';
import { formatBaseQty, localName, money } from '@/lib/format';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import { Tap, Thumb } from './kit';
import { dateLabel, OrderTimeline } from './OrderTimeline';
import { OrderStatusBadge } from './shared';
import { OfferBadge } from './OfferBadge';

export const ACTIVE = ['pending', 'accepted', 'ready'] as const;
export const isActive = (o: OrderRow) => (ACTIVE as readonly string[]).includes(o.status);

/** Accent strip colour for each status. */
const STRIP: Record<OrderStatus, readonly [string, string]> = {
  pending: ['#F59E0B', '#F97316'],
  accepted: ['#3B82F6', '#6366F1'],
  ready: ['#22C55E', '#10B981'],
  completed: ['#94A3B8', '#64748B'],
  rejected: ['#F87171', '#DC2626'],
  cancelled: ['#F87171', '#DC2626'],
};

const PREVIEW = 3;

/** Small payment chip next to the total: paid by card / UPI, waiting, or pay at the shop. */
function payChip(o: OrderRow): { label: 'pay_card' | 'pay_upi' | 'pay_claimed' | 'pay_unpaid' | 'pay_cash'; icon: React.ComponentProps<typeof Ionicons>['name']; bg: string; fg: string } | null {
  if (!o.payment_method) return null;
  if (o.payment_status === 'paid') return o.payment_method === 'card' ? { label: 'pay_card', icon: 'card', bg: '#DCFCE7', fg: '#15803D' } : { label: 'pay_upi', icon: 'checkmark-circle', bg: '#DCFCE7', fg: '#15803D' };
  if (o.payment_status === 'claimed') return { label: 'pay_claimed', icon: 'time', bg: '#EDE9FE', fg: '#5B21B6' };
  if (o.payment_method === 'cash') return { label: 'pay_cash', icon: 'cash-outline', bg: '#F1F5F9', fg: '#475569' };
  return { label: 'pay_unpaid', icon: 'alert-circle', bg: '#FEE2E2', fg: '#B91C1C' };
}

/** Order card used by both the customer and the shop owner. */
export function OrderCard({
  order,
  title,
  subtitle,
  avatar,
  onTitlePress,
  rating,
  actions,
  footer,
  viewer = 'customer',
}: {
  order: OrderRow;
  title: string;
  subtitle?: React.ReactNode;
  avatar?: React.ReactNode;
  onTitlePress?: () => void;
  rating?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  viewer?: 'customer' | 'owner';
}) {
  const { t, lang } = useApp();
  const live = isActive(order);
  const [expanded, setExpanded] = useState(false);
  const items = expanded ? order.items : order.items.slice(0, PREVIEW);
  const hidden = order.items.length - PREVIEW;
  const count = order.items.length;
  const delivery = order.fulfilment === 'delivery';
  const pay = payChip(order);

  return (
    <Animated.View layout={LinearTransition.duration(220)} style={[s.card, order.status === 'ready' && s.ready]}>
      <LinearGradient colors={STRIP[order.status]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.strip} />

      {/* Who + when + status */}
      <View style={s.head}>
        {avatar}
        <Tap onPress={onTitlePress} disabled={!onTitlePress} haptics={false} style={{ flex: 1, gap: 3, minWidth: 0 }}>
          <Text style={s.title} numberOfLines={1}>
            {title}
          </Text>
          <View style={s.metaRow}>
            <OrderStatusBadge status={order.status} delivery={delivery} />
            <Text style={s.meta} numberOfLines={1}>
              {dateLabel(order.created_at)} · #{order.code}
            </Text>
          </View>
          {subtitle}
        </Tap>
      </View>

      {/* Pickup ticket with the code digits, like a token at the counter */}
      {live && (
        <View style={s.ticket}>
          <View style={[s.notch, { left: -9 }]} />
          <View style={[s.notch, { right: -9 }]} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.ticketLabel}>{delivery ? t('deliveryCode') : t('pickupCode')}</Text>
            <Text style={s.ticketHint} numberOfLines={2}>
              {delivery ? (viewer === 'owner' ? t('askCodeOnDelivery') : t('giveCodeToRider')) : viewer === 'owner' ? t('askForCode') : t('showAtCounter')}
            </Text>
          </View>
          <View style={s.perforation} />
          <View style={s.digits}>
            {order.code.split('').map((d, i) => (
              <Animated.View key={`${order.id}-${i}`} entering={ZoomIn.delay(i * 70).springify()} style={s.digit}>
                <Text style={s.digitText}>{d}</Text>
              </Animated.View>
            ))}
          </View>
        </View>
      )}

      <OrderTimeline order={order} />

      {delivery && order.delivery_address ? (
        <View style={s.addr}>
          <Text style={{ fontSize: 20 }}>🛵</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.addrLabel}>{t('deliverTo')}</Text>
            <Text style={s.addrText} numberOfLines={3}>
              {order.delivery_address}
            </Text>
          </View>
        </View>
      ) : null}

      {/* What was ordered */}
      <View style={s.items}>
        <View style={s.itemsHead}>
          <Ionicons name="basket-outline" size={15} color={colors.muted} />
          <Text style={s.itemsTitle}>{t('itemsCount', { n: count })}</Text>
        </View>
        {items.map((it) => (
          <Animated.View key={it.product_id} entering={FadeIn.duration(200)} style={s.item}>
            <Thumb uri={it.image_url} size={38} radius={10} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.itemName} numberOfLines={1}>
                {localName(it.names, lang, it.catalog_key ?? undefined, it.primary_lang)}
              </Text>
              <Text style={s.itemQty} numberOfLines={1}>
                {formatBaseQty(it.base_qty, it.unit, t)} × {money(it.price)}/{it.unit_qty}
                {it.unit}
              </Text>
              {it.offer && it.saved ? <OfferBadge offer={it.offer} small /> : null}
            </View>
            <Text style={s.itemPrice}>{money(it.line_total)}</Text>
          </Animated.View>
        ))}
        {hidden > 0 && (
          <Tap onPress={() => setExpanded(!expanded)} haptics={false} style={s.more}>
            <Text style={s.moreText}>{expanded ? t('showLess') : t('moreItems', { n: hidden })}</Text>
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={colors.brand} />
          </Tap>
        )}
        {order.express || order.ready_by || order.pickup_at ? (
          <View style={s.timeBox}>
            {order.express ? (
              <Text style={s.urgent}>⚡ {t(order.express.from_minutes ? 'urgentWindow' : 'urgentWithin', { time: expressWindow(order.express, t) })}</Text>
            ) : null}
            {order.ready_by ? <Text style={s.timeLine}>🕒 {t('readyByLine', { when: whenText(order.ready_by) })}</Text> : null}
            {order.pickup_at ? <Text style={s.timeLine}>🚶 {t('pickupTimeLine', { when: whenText(order.pickup_at) })}</Text> : null}
          </View>
        ) : null}
        {order.note ? (
          <View style={s.note}>
            <Ionicons name="chatbubble-ellipses-outline" size={14} color={colors.muted} />
            <Text style={s.noteText}>{order.note}</Text>
          </View>
        ) : null}
        {delivery && order.delivery_fee ? (
          <View style={s.feeRow}>
            <Text style={s.feeLabel}>
              {t('deliveryFee')}
              {order.delivery_km != null ? ` · ${order.delivery_km} km` : ''}
            </Text>
            <Text style={s.feeValue}>{money(order.delivery_fee)}</Text>
          </View>
        ) : null}
        {Number(order.express_fee ?? 0) > 0 ? (
          <View style={s.feeRow}>
            <Text style={s.feeLabel}>{t('urgentFee')}</Text>
            <Text style={s.feeValue}>{money(Number(order.express_fee))}</Text>
          </View>
        ) : null}
        {Number(order.cash_fee ?? 0) > 0 ? (
          <View style={s.feeRow}>
            <Text style={s.feeLabel}>{t('cashFee')}</Text>
            <Text style={s.feeValue}>{money(Number(order.cash_fee))}</Text>
          </View>
        ) : null}
        <View style={s.totalRow}>
          <Text style={s.totalLabel}>{t('total')}</Text>
          {pay && (
            <View style={[s.pay, { backgroundColor: pay.bg }]}>
              <Ionicons name={pay.icon} size={12} color={pay.fg} />
              <Text style={[s.payText, { color: pay.fg }]}>{t(pay.label)}</Text>
            </View>
          )}
          <Text style={s.total}>{money(order.total)}</Text>
        </View>
      </View>

      {order.status === 'completed' && <BillButton order={order} viewer={viewer} />}
      {rating}
      {actions ? <View style={s.actions}>{actions}</View> : null}
      {footer}
    </Animated.View>
  );
}

/** Picked up / delivered orders get a bill (PDF) to download. */
function BillButton({ order, viewer }: { order: OrderRow; viewer: 'customer' | 'owner' }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const go = async () => {
    setBusy(true);
    setFailed(false);
    const ok = await openDownload(() => (viewer === 'owner' ? ownerBillLink(order.id) : customerBillLink(order.id)));
    setBusy(false);
    setFailed(!ok);
  };
  return (
    <Tap onPress={busy ? undefined : go} style={s.bill}>
      <View style={s.billIcon}>{busy ? <ActivityIndicator size="small" color="#0B7A3B" /> : <Ionicons name="document-text" size={18} color="#0B7A3B" />}</View>
      <View style={{ flex: 1 }}>
        <Text style={s.billTitle}>{t('downloadBill')}</Text>
        <Text style={s.billSub} numberOfLines={1}>
          {failed ? t('networkError') : t('downloadBillSub')}
        </Text>
      </View>
      <Ionicons name="download-outline" size={20} color="#0B7A3B" />
    </Tap>
  );
}

const s = themed(() =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.line,
      padding: 16,
      paddingTop: 18,
      gap: 14,
      overflow: 'hidden',
      boxShadow: '0 6px 20px rgba(15,23,42,0.06)',
    },
    ready: { borderColor: colors.open, borderWidth: 1.5 },
    strip: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    title: { fontSize: 16, fontWeight: '800', color: colors.ink, letterSpacing: -0.2 },
    meta: { fontSize: 12, color: colors.muted, fontWeight: '600', flexShrink: 1 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    ticket: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.brandSoft,
      borderRadius: 16,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: colors.brandLine,
      borderStyle: 'dashed',
    },
    notch: { position: 'absolute', top: '50%', marginTop: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.brandLine },
    ticketLabel: { fontSize: 12, fontWeight: '800', color: colors.brandDark, textTransform: 'uppercase', letterSpacing: 0.6 },
    ticketHint: { fontSize: 11.5, color: colors.brandDark, opacity: 0.8 },
    perforation: { width: 1, alignSelf: 'stretch', borderLeftWidth: 1.5, borderColor: colors.brandLine, borderStyle: 'dashed' },
    digits: { flexDirection: 'row', gap: 5 },
    digit: { width: 28, height: 38, borderRadius: 8, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
    digitText: { color: '#fff', fontSize: 20, fontWeight: '900' },
    items: { backgroundColor: colors.bg, borderRadius: 16, padding: 12, gap: 10 },
    itemsHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    itemsTitle: { fontSize: 12, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
    item: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    itemName: { fontSize: 14, fontWeight: '700', color: colors.ink },
    itemQty: { fontSize: 12, fontWeight: '600', color: colors.muted },
    itemPrice: { fontSize: 14, fontWeight: '800', color: colors.ink },
    more: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 2 },
    moreText: { fontSize: 13, fontWeight: '700', color: colors.brand },
    timeBox: { gap: 3, backgroundColor: '#ECFDF5', borderRadius: 10, padding: 8 },
    timeLine: { fontSize: 12.5, fontWeight: '700', color: '#065F46' },
    urgent: { fontSize: 12.5, fontWeight: '900', color: '#B91C1C' },
    note: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', backgroundColor: colors.card, borderRadius: 10, padding: 8 },
    noteText: { flex: 1, fontSize: 13, color: colors.inkSoft, fontStyle: 'italic' },
    addr: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFF6E0', borderRadius: 14, padding: 10 },
    addrLabel: { fontSize: 11, fontWeight: '900', color: '#9A5B00', textTransform: 'uppercase', letterSpacing: 0.5 },
    addrText: { fontSize: 14, fontWeight: '700', color: '#5A3A00' },
    feeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    feeLabel: { fontSize: 13, fontWeight: '700', color: colors.muted },
    feeValue: { fontSize: 14, fontWeight: '800', color: colors.ink },
    pay: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9, marginRight: 8 },
    payText: { fontSize: 11, fontWeight: '900' },
    totalRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.line, borderStyle: 'dashed', paddingTop: 10 },
    totalLabel: { flex: 1, fontSize: 14, fontWeight: '800', color: colors.inkSoft },
    total: { fontSize: 20, fontWeight: '900', color: colors.ink, letterSpacing: -0.3 },
    actions: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    bill: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: '#ECFDF3', borderWidth: 1, borderColor: '#BBF7D0' },
    billIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
    billTitle: { fontSize: 14, fontWeight: '800', color: '#14532D' },
    billSub: { fontSize: 11.5, fontWeight: '600', color: '#15803D' },
  }),
);
