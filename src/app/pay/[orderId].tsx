import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop } from '@/components/Backdrop';
import { Banner, Btn, IconBtn, Tap, TextField } from '@/components/kit';
import { haptic } from '@/components/ui';
import { useMyOrders, usePayInfo, usePayOrder } from '@/lib/api/hooks';
import { errorKey } from '@/lib/auth';
import { upiLink } from '@/lib/delivery';
import { money } from '@/lib/format';
import { useApp } from '@/lib/store';

type UpiApp = 'phonepe' | 'gpay' | 'paytm' | 'any';
const APPS: { id: UpiApp; label: string; color: string; letter: string }[] = [
  { id: 'phonepe', label: 'PhonePe', color: '#5F259F', letter: 'Pe' },
  { id: 'gpay', label: 'Google Pay', color: '#1A73E8', letter: 'G' },
  { id: 'paytm', label: 'Paytm', color: '#00B9F1', letter: 'P' },
  { id: 'any', label: 'UPI', color: '#0B7A3B', letter: '₹' },
];

/** Built-in test card — no real payment provider is connected yet. */
const TEST_OK = '4111111111111111';
const TEST_DECLINE = '4000000000000002';

const luhn = (n: string) => {
  let sum = 0;
  for (let i = 0; i < n.length; i++) {
    let d = Number(n[n.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
};
const expiryOk = (v: string) => {
  const m = /^(\d{2})\/(\d{2})$/.exec(v);
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
};

/** Pay for an order online: UPI apps straight to the shop's account, or the test card. */
export default function PayOrder() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { t } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const orders = useMyOrders();
  const pay = usePayOrder();
  const order = orders.data?.find((o) => o.id === orderId);
  const waiting = !!order && order.payment_status === 'unpaid' && order.status === 'pending';
  const info = usePayInfo(orderId, waiting).data;

  const [upiOpened, setUpiOpened] = useState(false);
  const [utr, setUtr] = useState('');
  const [card, setCard] = useState('');
  const [exp, setExp] = useState('');
  const [cvv, setCvv] = useState('');
  const [name, setName] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<'card' | 'upi' | null>(null);

  const toOrders = () => {
    if (router.canDismiss()) router.dismissAll();
    router.replace('/customer/orders');
  };

  if (!order) {
    return (
      <View style={[s.page, { alignItems: 'center', justifyContent: 'center' }]}>
        <Backdrop variant="yellow" count={10} />
        <ActivityIndicator color="#3D2600" />
      </View>
    );
  }

  const shopName = order.shop_name ?? '';
  const target = info?.available ? info : null;
  const paidAlready = order.payment_status && order.payment_status !== 'unpaid';

  if (done || paidAlready) {
    const how = done ?? (order.payment_status === 'claimed' ? 'upi' : 'card');
    return (
      <View style={[s.page, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 20, alignItems: 'center' }]}>
        <StatusBar style="dark" />
        <Backdrop variant="yellow" count={14} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 24 }}>
          <Animated.View entering={ZoomIn.duration(380)} style={s.check}>
            <Ionicons name="checkmark" size={52} color="#fff" />
          </Animated.View>
          <Animated.Text entering={FadeIn.delay(150)} style={s.poster}>
            {t('paymentDone')}
          </Animated.Text>
          <Animated.View entering={FadeInDown.delay(250)} style={s.receipt}>
            <Text style={s.receiptAmount}>{money(order.total)}</Text>
            <Text style={s.receiptTo}>{t('payTo', { shop: shopName })}</Text>
            <Text style={s.receiptSub}>{how === 'upi' ? t('upiClaimedSub') : t('paymentDoneSub')}</Text>
            {order.payment_ref ? <Text style={s.ref}>Ref: {order.payment_ref}</Text> : null}
            <View style={s.codeRow}>
              <Text style={s.codeLabel}>{order.fulfilment === 'delivery' ? t('deliveryCode') : t('pickupCode')}</Text>
              <Text style={s.code}>{order.code}</Text>
            </View>
          </Animated.View>
        </View>
        <View style={{ alignSelf: 'stretch', paddingHorizontal: 20 }}>
          <Btn title={t('viewOrders')} icon="bag-handle-outline" onPress={toOrders} />
        </View>
      </View>
    );
  }

  const confirm = async (method: 'upi' | 'card', ref?: string) => {
    setError(null);
    try {
      await pay.mutateAsync({ id: order.id, method, ref });
      haptic('success');
      setDone(method);
    } catch (e) {
      haptic('warning');
      setError(t(errorKey(e)));
    }
  };

  const openUpi = async (app: UpiApp) => {
    if (!target) return;
    setError(null);
    const dest = { upi: target.pa, name: target.pn, amount: target.amount, note: target.note };
    const link = upiLink(app, dest);
    try {
      await Linking.openURL(link);
    } catch {
      // That app isn't installed — fall back to the phone's UPI app chooser.
      try {
        await Linking.openURL(upiLink('any', dest));
      } catch {
        setError(t('somethingWrong'));
      }
    }
    setUpiOpened(true);
  };

  const payCard = async () => {
    setError(null);
    const n = card.replace(/\D/g, '');
    if (n.length !== 16 || !luhn(n) || !expiryOk(exp) || !/^\d{3}$/.test(cvv)) return setError(t('cardInvalid'));
    setProcessing(true);
    await new Promise((r) => setTimeout(r, 1600));
    setProcessing(false);
    if (n === TEST_DECLINE || n !== TEST_OK) {
      haptic('warning');
      return setError(t('cardDeclined'));
    }
    await confirm('card');
  };

  return (
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="dark" />
      <Backdrop variant="yellow" count={12} />
      <View style={[s.header, { paddingTop: insets.top + 8 }]}>
        <IconBtn icon="arrow-back" onPress={toOrders} />
        <View style={{ flex: 1 }}>
          <Text style={s.poster}>{t('payTitle', { amount: money(order.total) })}</Text>
          <Text style={s.to} numberOfLines={1}>
            {t('payTo', { shop: shopName })} · #{order.code}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        {/* Bill */}
        <Animated.View entering={FadeInDown.duration(300)} style={s.card}>
          <Row label={t('itemsTotal')} value={money(order.items_total ?? order.total)} />
          {order.fulfilment === 'delivery' && <Row label={`🛵 ${t('deliveryFee')}`} value={money(order.delivery_fee ?? 0)} />}
          <View style={s.line} />
          <Row label={t('total')} value={money(order.total)} big />
        </Animated.View>

        {/* UPI apps */}
        <Animated.View entering={FadeInDown.delay(80).duration(300)} style={s.card}>
          <Text style={s.title}>{t('payWithUpi')}</Text>
          <Text style={s.sub}>{t('payUpiSub')}</Text>
          {target ? (
            <>
              <View style={s.apps}>
                {APPS.map((a) => (
                  <Tap key={a.id} onPress={() => openUpi(a.id)} style={s.app}>
                    <View style={[s.appIcon, { backgroundColor: a.color }]}>
                      <Text style={s.appLetter}>{a.letter}</Text>
                    </View>
                    <Text style={s.appLabel} numberOfLines={1}>
                      {a.id === 'any' ? t('anyUpiApp') : a.label}
                    </Text>
                  </Tap>
                ))}
              </View>
              <View style={s.upiBox}>
                {Platform.OS === 'web' && <Text style={s.sub}>{t('upiOpenOnPhone')}</Text>}
                <Text style={s.upiId} selectable>
                  {target.label}
                </Text>
                <Text style={s.sub}>{target.pn}</Text>
              </View>
              {(upiOpened || Platform.OS === 'web') && (
                <Animated.View entering={FadeInDown.duration(250)} style={s.confirm}>
                  <Text style={s.confirmTitle}>{t('didYouPay')}</Text>
                  <TextField placeholder={t('upiRefOptional')} value={utr} onChangeText={setUtr} keyboardType="number-pad" maxLength={30} />
                  <Btn title={t('iHavePaid')} icon="checkmark-circle" onPress={() => confirm('upi', utr.trim() || undefined)} loading={pay.isPending && pay.variables?.method === 'upi'} />
                </Animated.View>
              )}
            </>
          ) : info ? (
            <Banner tone="warn" text={t('shopNoUpi')} />
          ) : (
            <ActivityIndicator color="#3D2600" />
          )}
        </Animated.View>

        {/* Test card */}
        <Animated.View entering={FadeInDown.delay(160).duration(300)} style={s.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="card" size={22} color="#3D2600" />
            <Text style={[s.title, { flex: 1 }]}>{t('payByCard')}</Text>
          </View>
          <View style={s.test}>
            <Text style={s.testTitle}>🧪 {t('testMode')}</Text>
            <Text style={s.testHint}>{t('testCardHint')}</Text>
          </View>
          <TextField
            label={t('cardNumber')}
            icon="card-outline"
            value={card}
            onChangeText={(v) =>
              setCard(
                v
                  .replace(/\D/g, '')
                  .slice(0, 16)
                  .replace(/(\d{4})(?=\d)/g, '$1 '),
              )
            }
            keyboardType="number-pad"
            placeholder="4111 1111 1111 1111"
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextField
              containerStyle={{ flex: 1 }}
              label={t('cardExpiry')}
              value={exp}
              onChangeText={(v) => {
                const d = v.replace(/\D/g, '').slice(0, 4);
                setExp(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
              }}
              keyboardType="number-pad"
              placeholder="12/30"
            />
            <TextField containerStyle={{ flex: 1 }} label={t('cardCvv')} value={cvv} onChangeText={(v) => setCvv(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" secure placeholder="123" />
          </View>
          <TextField label={t('cardName')} value={name} onChangeText={setName} autoCapitalize="words" icon="person-outline" />
          <Btn
            title={processing ? t('processingPayment') : t('payTitle', { amount: money(order.total) })}
            icon="lock-closed"
            onPress={payCard}
            loading={processing || (pay.isPending && pay.variables?.method === 'card')}
          />
        </Animated.View>

        {error && <Banner tone="error" text={error} />}
        <Text style={s.later} onPress={toOrders}>
          {t('awaitingPayment')}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Row({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={[s.rowLabel, big && { fontSize: 17, fontWeight: '900', color: '#1F1300' }]}>{label}</Text>
      <Text style={[s.rowValue, big && { fontSize: 24 }]}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F9BC3A' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  poster: { fontSize: 28, fontWeight: '900', color: '#FFFFFF', textShadowColor: '#3D2600', textShadowOffset: { width: 2, height: 3 }, textShadowRadius: 0.5 },
  to: { fontSize: 14, fontWeight: '800', color: '#3D2600' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 16, gap: 12, shadowColor: '#3D2600', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  title: { fontSize: 18, fontWeight: '900', color: '#1F1300' },
  sub: { fontSize: 13, fontWeight: '600', color: '#6B5A3A', marginTop: -6 },
  line: { height: 1, backgroundColor: '#F1E6CC' },
  rowLabel: { fontSize: 14, fontWeight: '700', color: '#6B5A3A' },
  rowValue: { fontSize: 16, fontWeight: '900', color: '#1F1300' },
  apps: { flexDirection: 'row', gap: 8 },
  app: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: 16, backgroundColor: '#FFF7E6' },
  appIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  appLetter: { color: '#fff', fontSize: 18, fontWeight: '900' },
  appLabel: { fontSize: 12, fontWeight: '800', color: '#3D2600' },
  upiBox: { alignItems: 'center', gap: 6, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: '#E9D9B5', borderStyle: 'dashed' },
  upiId: { fontSize: 18, fontWeight: '900', color: '#5F259F' },
  confirm: { gap: 10, padding: 12, borderRadius: 16, backgroundColor: '#F0FDF4' },
  confirmTitle: { fontSize: 15, fontWeight: '900', color: '#0B5D2E' },
  test: { backgroundColor: '#FEF3C7', borderRadius: 14, padding: 10, gap: 2, borderWidth: 1, borderColor: '#FCD34D' },
  testTitle: { fontSize: 13, fontWeight: '900', color: '#92400E' },
  testHint: { fontSize: 12.5, fontWeight: '700', color: '#92400E' },
  later: { textAlign: 'center', fontSize: 13, fontWeight: '700', color: '#3D2600', paddingHorizontal: 20 },
  check: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: '#fff' },
  receipt: { alignSelf: 'stretch', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 24, padding: 20 },
  receiptAmount: { fontSize: 36, fontWeight: '900', color: '#1F1300' },
  receiptTo: { fontSize: 15, fontWeight: '800', color: '#6B5A3A' },
  receiptSub: { fontSize: 13, fontWeight: '600', color: '#6B5A3A', textAlign: 'center' },
  ref: { fontSize: 12, fontWeight: '700', color: '#9CA3AF' },
  codeRow: { marginTop: 8, alignItems: 'center', gap: 2, backgroundColor: '#FFF7E6', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 20 },
  codeLabel: { fontSize: 11, fontWeight: '900', color: '#9A5B00', textTransform: 'uppercase', letterSpacing: 0.6 },
  code: { fontSize: 30, fontWeight: '900', color: '#1F1300', letterSpacing: 8 },
});
