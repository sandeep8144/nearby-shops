import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Btn, IconBtn, Tap, TextField, Toggle } from '@/components/kit';
import { OwnerHeader, OwnerPage } from '@/components/owner/OwnerHeader';
import { PayoutPendingCard, PayoutPinSheet } from '@/components/owner/PayoutSecurity';
import { errorKey } from '@/lib/auth';
import { useMyShop, useUpdateShop } from '@/lib/api/hooks';
import type { ShopRow } from '@/lib/api/types';
import { deliveryQuote, isValidUpi } from '@/lib/delivery';
import { money } from '@/lib/format';
import { useApp } from '@/lib/store';

const num = (v: string) => Number(v.replace(',', '.'));

/** Shop owner: home delivery charges and the UPI ID customers pay into. */
export default function DeliverySettings() {
  const shop = useMyShop().data;
  // The form starts from the saved values, so wait for the shop to load.
  if (!shop) return <OwnerPage>{null}</OwnerPage>;
  return <SettingsForm key={shop.id} shop={shop} />;
}

function SettingsForm({ shop }: { shop: ShopRow }) {
  const { t } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const update = useUpdateShop();

  const [enabled, setEnabled] = useState(!!shop.delivery_enabled);
  const [perKm, setPerKm] = useState(String(shop.delivery_per_km ?? 10));
  const [minFee, setMinFee] = useState(String(shop.delivery_min_fee ?? 10));
  const [maxKm, setMaxKm] = useState(String(shop.delivery_max_km ?? 3));
  const [upi, setUpi] = useState(shop.upi_id ?? '');
  const [upiName, setUpiName] = useState(shop.upi_name ?? shop.owner_name ?? '');
  const [method, setMethod] = useState<'upi' | 'bank'>(shop.payout_method ?? 'upi');
  // The saved account number is never sent back; leave empty to keep it.
  const [acct, setAcct] = useState('');
  const [ifsc, setIfsc] = useState(shop.bank_ifsc ?? '');
  const [holder, setHolder] = useState(shop.bank_holder ?? shop.owner_name ?? '');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pinSheet, setPinSheet] = useState(false);
  // Saved payout values, to tell whether the owner changed where customers pay.
  const saved = useRef({ method, upi: upi.trim(), upiName: upiName.trim(), ifsc: ifsc.trim(), holder: holder.trim() });

  const rates = { delivery_enabled: true, delivery_per_km: num(perKm) || 0, delivery_min_fee: num(minFee) || 0, delivery_max_km: num(maxKm) || 1 };
  const examples = [100, 500, 1000, 2500].filter((m) => m / 1000 <= rates.delivery_max_km);

  const save = async (pin?: string): Promise<string | null> => {
    setMsg(null);
    const fail = (text: string) => (setMsg({ tone: 'error', text }), text);
    if (upi.trim() && !isValidUpi(upi)) return fail(t('invalidUpi'));
    const acctDigits = acct.replace(/\s/g, '');
    if (acctDigits && !/^\d{9,18}$/.test(acctDigits)) return fail(t('invalidAccount'));
    if (method === 'bank') {
      if (!acctDigits && !shop.has_bank_account) return fail(t('invalidAccount'));
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc.trim().toUpperCase())) return fail(t('invalidIfsc'));
    }
    if (!(rates.delivery_max_km >= 0.5 && rates.delivery_max_km <= 50)) return fail(t('maxKm') + ': 0.5 – 50');
    const was = saved.current;
    const payoutChanged =
      !!acctDigits || method !== was.method || upi.trim() !== was.upi || upiName.trim() !== was.upiName || ifsc.trim().toUpperCase() !== was.ifsc.toUpperCase() || holder.trim() !== was.holder;
    // Changing where customers pay needs the payout PIN.
    if (payoutChanged && !pin) {
      setPinSheet(true);
      return null;
    }
    try {
      const result = await update.mutateAsync({
        id: shop.id,
        patch: {
          delivery_enabled: enabled,
          delivery_per_km: rates.delivery_per_km,
          delivery_min_fee: rates.delivery_min_fee,
          delivery_max_km: rates.delivery_max_km,
          ...(payoutChanged
            ? {
                upi_id: upi.trim() || null,
                upi_name: upiName.trim() || null,
                payout_method: method,
                ...(acctDigits ? { bank_account: acctDigits } : {}),
                bank_ifsc: ifsc.trim() ? ifsc.trim().toUpperCase() : null,
                bank_holder: holder.trim() || null,
                ...(shop.payout_pin_set ? { payout_pin: pin } : { new_payout_pin: pin }),
              }
            : {}),
        },
      });
      setAcct('');
      setPinSheet(false);
      if (payoutChanged) saved.current = { method, upi: upi.trim(), upiName: upiName.trim(), ifsc: ifsc.trim(), holder: holder.trim() };
      setMsg({ tone: 'success', text: payoutChanged && result.payout_pending ? t('payoutChangeSaved') : t('settingsSaved') });
      return null;
    } catch (e) {
      const text = t(errorKey(e));
      // A wrong PIN is shown inside the PIN sheet; anything else on the page.
      if (!pin) setMsg({ tone: 'error', text });
      return text;
    }
  };

  return (
    <OwnerPage>
      <OwnerHeader title={t('deliverySettings')} subtitle={t('deliverySettingsSub')} right={<IconBtn icon="close" onPress={() => router.back()} bordered={false} />} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
          {/* Home delivery */}
          <Animated.View entering={FadeInDown.duration(300)} style={s.card}>
            <View style={s.head}>
              <View style={[s.icon, { backgroundColor: '#E08A00' }]}>
                <Text style={{ fontSize: 24 }}>🛵</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{t('offerDelivery')}</Text>
                <Text style={s.sub}>{t('offerDeliverySub')}</Text>
              </View>
              <Toggle value={enabled} onChange={setEnabled} />
            </View>
            {enabled && (
              <>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TextField containerStyle={{ flex: 1 }} label={t('perKmRate')} value={perKm} onChangeText={setPerKm} keyboardType="decimal-pad" prefix="₹" />
                  <TextField containerStyle={{ flex: 1 }} label={t('minFee')} value={minFee} onChangeText={setMinFee} keyboardType="decimal-pad" prefix="₹" />
                </View>
                <TextField label={t('maxKm')} value={maxKm} onChangeText={setMaxKm} keyboardType="decimal-pad" icon="navigate-outline" />
                <View style={s.examples}>
                  <Text style={s.exTitle}>{t('feeExamples')}</Text>
                  <View style={s.exRow}>
                    {examples.map((m) => (
                      <View key={m} style={s.exChip}>
                        <Text style={s.exDist}>{m < 1000 ? `${m} m` : `${m / 1000} km`}</Text>
                        <Text style={s.exFee}>{money(deliveryQuote(rates, m).fee)}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </>
            )}
          </Animated.View>

          {/* Where customers pay: UPI ID or bank account (both saved encrypted) */}
          <Animated.View entering={FadeInDown.delay(80).duration(300)} style={s.card}>
            <View style={s.head}>
              <View style={[s.icon, { backgroundColor: '#5B21B6' }]}>
                <Ionicons name="wallet" size={24} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{t('payoutTitle')}</Text>
                <Text style={s.sub}>{method === 'upi' ? t('upiExplain') : t('bankExplain')}</Text>
              </View>
            </View>
            <View style={s.seg}>
              {(['upi', 'bank'] as const).map((m) => (
                <Tap key={m} onPress={() => setMethod(m)} style={[s.segBtn, method === m && s.segOn]}>
                  <Ionicons name={m === 'upi' ? 'at' : 'business'} size={16} color={method === m ? '#fff' : '#5B21B6'} />
                  <Text style={[s.segText, method === m && { color: '#fff' }]}>{m === 'upi' ? t('payoutUpi') : t('payoutBank')}</Text>
                </Tap>
              ))}
            </View>
            {method === 'upi' ? (
              <>
                <TextField label={t('upiId')} placeholder={t('upiIdHint')} value={upi} onChangeText={setUpi} autoCapitalize="none" autoCorrect={false} icon="at-outline" />
                <TextField label={t('upiName')} value={upiName} onChangeText={setUpiName} autoCapitalize="words" icon="person-outline" />
                <Text style={s.tip}>💡 {t('businessUpiTip')}</Text>
              </>
            ) : (
              <>
                <TextField
                  label={t('bankAccount')}
                  hint={shop.bank_account_masked ? t('bankAccountSaved', { acct: shop.bank_account_masked }) : undefined}
                  placeholder={shop.bank_account_masked ?? '000123456789'}
                  value={acct}
                  onChangeText={(v) => setAcct(v.replace(/\D/g, '').slice(0, 18))}
                  keyboardType="number-pad"
                  icon="card-outline"
                  secure
                />
                <TextField label={t('bankIfsc')} placeholder={t('bankIfscHint')} value={ifsc} onChangeText={(v) => setIfsc(v.toUpperCase().slice(0, 11))} autoCapitalize="characters" autoCorrect={false} icon="business-outline" />
                <TextField label={t('bankHolder')} value={holder} onChangeText={setHolder} autoCapitalize="words" icon="person-outline" />
                <View style={s.warn}>
                  <Ionicons name="warning" size={18} color="#B45309" />
                  <Text style={s.warnText}>{t('bankWarning')}</Text>
                </View>
              </>
            )}
            <View style={s.lock}>
              <Ionicons name="lock-closed" size={16} color="#15803D" />
              <Text style={s.lockText}>{t('encryptedNote')}</Text>
            </View>
          </Animated.View>

          <PayoutPendingCard shop={shop} />
          {msg && <Banner tone={msg.tone} text={msg.text} />}
          <Btn title={t('save')} icon="checkmark" onPress={() => void save()} loading={update.isPending && !pinSheet} />
        </ScrollView>
      </KeyboardAvoidingView>
      <PayoutPinSheet visible={pinSheet} creating={!shop.payout_pin_set} onClose={() => setPinSheet(false)} onSubmit={(pin) => save(pin)} />
    </OwnerPage>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 16, gap: 14, boxShadow: '0 6px 18px rgba(11,122,59,0.10)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '900', color: '#0F3D22' },
  sub: { fontSize: 13, fontWeight: '600', color: '#4B6B57', lineHeight: 18 },
  examples: { backgroundColor: '#FFF6E0', borderRadius: 16, padding: 12, gap: 8 },
  exTitle: { fontSize: 12, fontWeight: '900', color: '#9A5B00', textTransform: 'uppercase', letterSpacing: 0.5 },
  exRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  exChip: { flex: 1, minWidth: 64, alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, paddingVertical: 8, gap: 2 },
  exDist: { fontSize: 12, fontWeight: '700', color: '#6B7280' },
  exFee: { fontSize: 17, fontWeight: '900', color: '#0B7A3B' },
  seg: { flexDirection: 'row', gap: 8, backgroundColor: '#F3EEFF', padding: 4, borderRadius: 14 },
  segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 11 },
  segOn: { backgroundColor: '#5B21B6' },
  segText: { fontSize: 14, fontWeight: '900', color: '#5B21B6' },
  warn: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: '#FFF7E6', borderRadius: 12, padding: 10, borderWidth: 1, borderColor: '#FCD9A0' },
  warnText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: '#92400E', lineHeight: 17 },
  tip: { fontSize: 12, fontWeight: '700', color: '#6B5A3A', lineHeight: 17 },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F0FDF4', borderRadius: 12, padding: 10 },
  lockText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#15803D' },
  apps: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  app: { fontSize: 12, fontWeight: '800', color: '#5B21B6', backgroundColor: '#EFE7FF', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, overflow: 'hidden' },
});
