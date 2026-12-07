import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Btn, IconBtn, TextField, Toggle } from '@/components/kit';
import { OwnerHeader, OwnerPage } from '@/components/owner/OwnerHeader';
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
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const rates = { delivery_enabled: true, delivery_per_km: num(perKm) || 0, delivery_min_fee: num(minFee) || 0, delivery_max_km: num(maxKm) || 1 };
  const examples = [100, 500, 1000, 2500].filter((m) => m / 1000 <= rates.delivery_max_km);

  const save = async () => {
    setMsg(null);
    if (upi.trim() && !isValidUpi(upi)) return setMsg({ tone: 'error', text: t('invalidUpi') });
    if (!(rates.delivery_max_km >= 0.5 && rates.delivery_max_km <= 50)) return setMsg({ tone: 'error', text: t('maxKm') + ': 0.5 – 50' });
    try {
      await update.mutateAsync({
        id: shop.id,
        patch: {
          delivery_enabled: enabled,
          delivery_per_km: rates.delivery_per_km,
          delivery_min_fee: rates.delivery_min_fee,
          delivery_max_km: rates.delivery_max_km,
          upi_id: upi.trim() || null,
          upi_name: upiName.trim() || null,
        },
      });
      setMsg({ tone: 'success', text: t('settingsSaved') });
    } catch {
      setMsg({ tone: 'error', text: t('somethingWrong') });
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

          {/* UPI */}
          <Animated.View entering={FadeInDown.delay(80).duration(300)} style={s.card}>
            <View style={s.head}>
              <View style={[s.icon, { backgroundColor: '#5B21B6' }]}>
                <Ionicons name="wallet" size={24} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{t('upiId')}</Text>
                <Text style={s.sub}>{t('upiExplain')}</Text>
              </View>
            </View>
            <TextField label={t('upiId')} placeholder={t('upiIdHint')} value={upi} onChangeText={setUpi} autoCapitalize="none" autoCorrect={false} icon="at-outline" />
            <TextField label={t('upiName')} value={upiName} onChangeText={setUpiName} autoCapitalize="words" icon="person-outline" />
            <View style={s.apps}>
              {['PhonePe', 'Google Pay', 'Paytm', 'BHIM'].map((a) => (
                <Text key={a} style={s.app}>
                  {a}
                </Text>
              ))}
            </View>
          </Animated.View>

          {msg && <Banner tone={msg.tone} text={msg.text} />}
          <Btn title={t('save')} icon="checkmark" onPress={save} loading={update.isPending} />
        </ScrollView>
      </KeyboardAvoidingView>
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
  apps: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  app: { fontSize: 12, fontWeight: '800', color: '#5B21B6', backgroundColor: '#EFE7FF', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, overflow: 'hidden' },
});
